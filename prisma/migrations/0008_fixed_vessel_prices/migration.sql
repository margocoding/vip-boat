-- Persist technical-time defaults without changing the existing JSON settings contract.
WITH defaulted AS (
  SELECT
    key,
    revision,
    CASE
      WHEN payload ? 'common' THEN jsonb_set(
        payload,
        '{common,config}',
        COALESCE(payload #> '{common,config}', '{}'::jsonb) || jsonb_build_object(
          'technicalTimeHours', COALESCE(NULLIF(payload #> '{common,config,technicalTimeHours}', 'null'::jsonb), '1.5'::jsonb),
          'technicalTimePercent', COALESCE(NULLIF(payload #> '{common,config,technicalTimePercent}', 'null'::jsonb), '50'::jsonb)
        ),
        true
      )
      ELSE payload || jsonb_build_object(
        'technicalTimeHours', COALESCE(NULLIF(payload->'technicalTimeHours', 'null'::jsonb), '1.5'::jsonb),
        'technicalTimePercent', COALESCE(NULLIF(payload->'technicalTimePercent', 'null'::jsonb), '50'::jsonb)
      )
    END AS payload
  FROM vip_boat_records
  WHERE key = 'settings/pricing' AND jsonb_typeof(payload) = 'object'
), category_defaults AS (
  SELECT
    key,
    revision,
    CASE
      WHEN jsonb_typeof(payload->'categories') = 'object' THEN jsonb_set(
        payload,
        '{categories}',
        COALESCE((
          SELECT jsonb_object_agg(category.key,
            CASE
              WHEN jsonb_typeof(category.value->'config') = 'object' THEN jsonb_set(
                category.value,
                '{config}',
                (category.value->'config') || jsonb_build_object(
                  'technicalTimeHours', COALESCE(NULLIF(category.value #> '{config,technicalTimeHours}', 'null'::jsonb), '1.5'::jsonb),
                  'technicalTimePercent', COALESCE(NULLIF(category.value #> '{config,technicalTimePercent}', 'null'::jsonb), '50'::jsonb)
                ),
                true
              )
              ELSE category.value
            END
          )
          FROM jsonb_each(payload->'categories') AS category(key, value)
        ), '{}'::jsonb),
        true
      )
      ELSE payload
    END AS payload
  FROM defaulted
)
UPDATE vip_boat_records AS record
SET payload = category_defaults.payload,
    revision = record.revision + 1
FROM category_defaults
WHERE record.key = category_defaults.key;

-- Convert each saved vessel calendar from base-price multipliers to final hourly prices.
CREATE FUNCTION vip_boat_fixed_rate_calendar(base_price integer, source jsonb)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  prices jsonb := '[]'::jsonb;
  fixed_special_dates jsonb := '[]'::jsonb;
  windows jsonb := '[]'::jsonb;
  price_window jsonb;
  event jsonb;
  season jsonb;
  season_key text;
  season_label text;
  season_factor numeric;
  weekend_factor numeric := COALESCE((source->>'weekend')::numeric, 1);
  time_band jsonb := COALESCE(source->'timeBand', '{"startHour":18,"endHour":8,"factor":1}'::jsonb);
  start_hour integer := COALESCE((time_band->>'startHour')::integer, 18);
  end_hour integer := COALESCE((time_band->>'endHour')::integer, 8);
  time_factor numeric := COALESCE((time_band->>'factor')::numeric, 1);
  window_factor numeric;
  special_price integer;
  event_factor numeric;
BEGIN
  IF base_price IS NULL OR base_price < 1 OR jsonb_typeof(source) <> 'object' THEN
    RETURN source;
  END IF;
  IF jsonb_typeof(source->'hourlyPrices') = 'array' THEN
    RETURN source;
  END IF;

  IF start_hour = end_hour THEN
    windows := jsonb_build_array(jsonb_build_object('startHour', 0, 'endHour', 24, 'factor', 1));
  ELSIF start_hour = 0 AND end_hour = 24 THEN
    windows := jsonb_build_array(jsonb_build_object('startHour', 0, 'endHour', 24, 'factor', time_factor));
  ELSE
    windows := jsonb_build_array(
      jsonb_build_object('startHour', start_hour, 'endHour', end_hour, 'factor', time_factor),
      jsonb_build_object(
        'startHour', CASE WHEN end_hour = 24 THEN 0 ELSE end_hour END,
        'endHour', CASE WHEN start_hour = 0 THEN 24 ELSE start_hour END,
        'factor', 1
      )
    );
  END IF;

  -- The all-year rows provide the former base tariff outside explicit seasons.
  FOR price_window IN SELECT value FROM jsonb_array_elements(windows) AS item(value) LOOP
    window_factor := (price_window->>'factor')::numeric;
    prices := prices || jsonb_build_array(jsonb_build_object(
      'label', 'Базовый тариф', 'from', '01-01', 'to', '12-31',
      'startHour', (price_window->>'startHour')::integer,
      'endHour', CASE WHEN (price_window->>'endHour')::integer = 0 THEN 24 ELSE (price_window->>'endHour')::integer END,
      'weekdayPrice', round(base_price * window_factor)::integer,
      'weekendPrice', round(base_price * weekend_factor * window_factor)::integer
    ));
  END LOOP;

  -- Later rows win when seasons overlap, matching the old priority: peak, spring, summer, autumn.
  FOREACH season_key IN ARRAY ARRAY['autumn', 'summer', 'spring', 'peak'] LOOP
    season := source #> ARRAY['seasons', season_key];
    IF jsonb_typeof(season) = 'object' THEN
      season_factor := COALESCE((season->>'factor')::numeric, 1);
      season_label := CASE season_key
        WHEN 'spring' THEN 'Весна · низкий сезон'
        WHEN 'summer' THEN 'Лето · средний сезон'
        WHEN 'peak' THEN 'Лето · высокий сезон'
        ELSE 'Осень · низкий сезон'
      END;
      FOR price_window IN SELECT value FROM jsonb_array_elements(windows) AS item(value) LOOP
        window_factor := (price_window->>'factor')::numeric;
        prices := prices || jsonb_build_array(jsonb_build_object(
          'label', season_label, 'season', season_key, 'from', season->>'from', 'to', season->>'to',
          'startHour', (price_window->>'startHour')::integer,
          'endHour', CASE WHEN (price_window->>'endHour')::integer = 0 THEN 24 ELSE (price_window->>'endHour')::integer END,
          'weekdayPrice', round(base_price * season_factor * window_factor)::integer,
          'weekendPrice', round(base_price * season_factor * weekend_factor * window_factor)::integer
        ));
      END LOOP;
    END IF;
  END LOOP;

  FOR event IN SELECT value FROM jsonb_array_elements(
    CASE WHEN jsonb_typeof(source->'specialDates') = 'array' THEN source->'specialDates' ELSE '[]'::jsonb END
  ) AS item(value) LOOP
    IF event ? 'price' THEN
      special_price := (event->>'price')::integer;
    ELSIF event ? 'factor' THEN
      -- A factor event replaced only the season factor. Keep the existing
      -- weekend and time-of-day rules by materializing its final hourly prices.
      event_factor := (event->>'factor')::numeric;
      FOR price_window IN SELECT value FROM jsonb_array_elements(windows) AS item(value) LOOP
        window_factor := (price_window->>'factor')::numeric;
        prices := prices || jsonb_build_array(jsonb_build_object(
          'label', event->>'label', 'from', event->>'from', 'to', event->>'to',
          'startHour', (price_window->>'startHour')::integer,
          'endHour', CASE WHEN (price_window->>'endHour')::integer = 0 THEN 24 ELSE (price_window->>'endHour')::integer END,
          'weekdayPrice', round(base_price * event_factor * window_factor)::integer,
          'weekendPrice', round(base_price * event_factor * weekend_factor * window_factor)::integer
        ));
      END LOOP;
      CONTINUE;
    ELSE
      CONTINUE;
    END IF;
    fixed_special_dates := fixed_special_dates || jsonb_build_array(jsonb_build_object(
      'label', event->>'label', 'from', event->>'from', 'to', event->>'to', 'price', special_price
    ));
  END LOOP;

  RETURN jsonb_build_object('hourlyPrices', prices, 'specialDates', fixed_special_dates);
END;
$$;

UPDATE vip_boat_records
SET payload = jsonb_set(
      payload,
      '{rentalRates}',
      vip_boat_fixed_rate_calendar((payload->>'price')::integer, payload->'rentalRates'),
      true
    ),
    revision = revision + 1
WHERE key >= 'catalog-vessels/'
  AND key < 'catalog-vessels0'
  AND jsonb_typeof(payload->'rentalRates') = 'object'
  AND jsonb_typeof(payload->'rentalRates'->'hourlyPrices') IS DISTINCT FROM 'array';

DROP FUNCTION vip_boat_fixed_rate_calendar(integer, jsonb);
