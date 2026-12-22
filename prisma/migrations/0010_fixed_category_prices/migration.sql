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
    IF event ? 'price' AND event->>'price' IS NOT NULL THEN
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


-- Materialize category tariffs for every existing source or managed vessel.
WITH pricing AS (
 SELECT COALESCE((SELECT payload FROM vip_boat_records WHERE key='settings/pricing'),'{}'::jsonb) AS p
), source AS (
 SELECT split_part(key,'/',2) AS section, split_part(key,'/',3) AS slug,
        (payload #>> '{}')::jsonb AS data
 FROM vip_boat_records WHERE key LIKE 'source-catalog/%' AND split_part(key,'/',2) IN ('arenda-yachty','arenda-catera','arenda-teplohoda','arenda-parusnyh-yacht')
), managed AS (
 SELECT split_part(key,'/',2) AS slug, payload AS data
 FROM vip_boat_records WHERE key LIKE 'catalog-vessels/%'
), vessels AS (
 SELECT s.slug, COALESCE(m.data->>'section',s.section) AS section,
        COALESCE(s.data,'{}'::jsonb) || COALESCE(m.data,'{}'::jsonb) AS data, m.slug IS NOT NULL AS managed
 FROM source s LEFT JOIN managed m USING(slug)
 UNION ALL
 SELECT m.slug,m.data->>'section',m.data,true FROM managed m
 WHERE NOT EXISTS (SELECT 1 FROM source s WHERE s.slug=m.slug)
), resolved AS (
 SELECT v.*, COALESCE(NULLIF(p #> ARRAY['categories',v.section,'config'],'null'::jsonb),NULLIF(p #> '{common,config}','null'::jsonb),p) AS config
 FROM vessels v CROSS JOIN pricing
), calendars AS (
 SELECT *, CASE WHEN jsonb_typeof(data->'rentalRates')='object' THEN data->'rentalRates'
   WHEN jsonb_typeof(config->'rates')='object' THEN config->'rates'
   ELSE jsonb_build_object(
     'seasons',jsonb_build_object(
       'spring',NULL,'autumn',NULL,
       'summer',jsonb_build_object('from','05-22','to','09-13','factor',COALESCE((config->>'season')::numeric,1.25)),
       'peak',jsonb_build_object('from','06-10','to','07-05','factor',COALESCE((config->>'peak')::numeric,1.5))),
     'weekend',COALESCE((config->>'weekend')::numeric,1.1),
     'timeBand',jsonb_build_object('startHour',18,'endHour',8,'factor',COALESCE((config->>'evening')::numeric,1.12)),
     'specialDates','[]'::jsonb) END AS rates
 FROM resolved
), converted AS (
 SELECT slug, managed, data,
   CASE WHEN jsonb_typeof(rates->'hourlyPrices')='array' THEN rates
   ELSE vip_boat_fixed_rate_calendar((data->>'price')::integer,rates) END AS fixed
 FROM calendars WHERE (data->>'price') ~ '^[1-9][0-9]*$'
)
INSERT INTO vip_boat_records(key,payload,revision)
SELECT 'fixed-rates/'||slug, jsonb_build_object('slug',slug,'rates',fixed || '{"calendarReferenceHour":12}'::jsonb), 1
FROM converted WHERE jsonb_typeof(fixed->'hourlyPrices')='array'
ON CONFLICT(key) DO NOTHING;

-- Convert any remaining explicitly saved vessel calendars in place.
UPDATE vip_boat_records
SET payload=jsonb_set(payload,'{rentalRates}',vip_boat_fixed_rate_calendar((payload->>'price')::integer,payload->'rentalRates') || '{"calendarReferenceHour":12}'::jsonb),
 revision=revision+1
WHERE key LIKE 'catalog-vessels/%' AND (payload->>'price') ~ '^[1-9][0-9]*$'
 AND jsonb_typeof(payload->'rentalRates')='object'
 AND jsonb_typeof(payload->'rentalRates'->'hourlyPrices') IS DISTINCT FROM 'array';

-- A null calendar previously meant inheritance. Remove it so the materialized
-- fixed calendar is used until the administrator explicitly selects the base price.
UPDATE vip_boat_records SET payload=payload - 'rentalRates', revision=revision+1
WHERE key LIKE 'catalog-vessels/%' AND payload->'rentalRates'='null'::jsonb;

-- Preserve shared special dates for vessels with their own calendars.
WITH pricing AS (
 SELECT payload AS p FROM vip_boat_records WHERE key='settings/pricing'
), shared AS (
 SELECT r.key, vip_boat_fixed_rate_calendar((r.payload->>'price')::integer,
   COALESCE(NULLIF(p #> ARRAY['categories',r.payload->>'section','config','rates'],'null'::jsonb),
            NULLIF(p #> '{common,config,rates}','null'::jsonb), '{}'::jsonb)) AS calendar
 FROM vip_boat_records r CROSS JOIN pricing
 WHERE r.key LIKE 'catalog-vessels/%' AND (r.payload->>'price') ~ '^[1-9][0-9]* Remove obsolete multiplier settings.
UPDATE vip_boat_records SET payload = CASE WHEN payload ? 'common' THEN
  jsonb_set(jsonb_set(payload,'{common,config}',(payload #> '{common,config}') - ARRAY['peak','season','weekend','evening','rates']),
    '{categories}', COALESCE((SELECT jsonb_object_agg(c.key, CASE WHEN jsonb_typeof(c.value->'config')='object'
      THEN jsonb_set(c.value,'{config}',(c.value->'config') - ARRAY['peak','season','weekend','evening','rates'])
      ELSE c.value END) FROM jsonb_each(COALESCE(payload->'categories','{}'::jsonb)) c), '{}'::jsonb))
 ELSE payload - ARRAY['peak','season','weekend','evening','rates'] END,
 revision=revision+1 WHERE key='settings/pricing';
DROP FUNCTION vip_boat_fixed_rate_calendar(integer,jsonb);

   AND jsonb_typeof(r.payload->'rentalRates'->'hourlyPrices')='array'
), additions AS (
 SELECT key,
   COALESCE((SELECT jsonb_agg(x) FROM jsonb_array_elements(calendar->'specialDates') x),'[]'::jsonb) AS dates,
   COALESCE((SELECT jsonb_agg(x) FROM jsonb_array_elements(calendar->'hourlyPrices') x
     WHERE length(x->>'from')=10),'[]'::jsonb) AS hours
 FROM shared
)
UPDATE vip_boat_records r SET
 payload=jsonb_set(jsonb_set(r.payload,'{rentalRates,specialDates}',
   COALESCE(r.payload #> '{rentalRates,specialDates}','[]'::jsonb) || a.dates),
   '{rentalRates,hourlyPrices}',COALESCE(r.payload #> '{rentalRates,hourlyPrices}','[]'::jsonb) || a.hours),
 revision=r.revision+1
FROM additions a WHERE r.key=a.key AND (a.dates <> '[]'::jsonb OR a.hours <> '[]'::jsonb);

-- Category calendars were materialized above. Remove obsolete multiplier settings.
UPDATE vip_boat_records SET payload = CASE WHEN payload ? 'common' THEN
  jsonb_set(jsonb_set(payload,'{common,config}',(payload #> '{common,config}') - ARRAY['peak','season','weekend','evening','rates']),
    '{categories}', COALESCE((SELECT jsonb_object_agg(c.key, CASE WHEN jsonb_typeof(c.value->'config')='object'
      THEN jsonb_set(c.value,'{config}',(c.value->'config') - ARRAY['peak','season','weekend','evening','rates'])
      ELSE c.value END) FROM jsonb_each(COALESCE(payload->'categories','{}'::jsonb)) c), '{}'::jsonb))
 ELSE payload - ARRAY['peak','season','weekend','evening','rates'] END,
 revision=revision+1 WHERE key='settings/pricing';
DROP FUNCTION vip_boat_fixed_rate_calendar(integer,jsonb);
