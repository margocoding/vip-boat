-- A calendar date reflects its standard daytime tariff. Night rates remain in
-- the hourly price schedule, but do not make every date look like a high-rate day.
UPDATE vip_boat_records
SET payload = jsonb_set(
      payload,
      '{rentalRates,calendarReferenceHour}',
      '12'::jsonb,
      true
    ),
    revision = revision + 1
WHERE key >= 'catalog-vessels/'
  AND key < 'catalog-vessels0'
  AND jsonb_typeof(payload->'rentalRates') = 'object'
  AND jsonb_typeof(payload->'rentalRates'->'hourlyPrices') = 'array'
  AND NOT (payload->'rentalRates' ? 'calendarReferenceHour');
