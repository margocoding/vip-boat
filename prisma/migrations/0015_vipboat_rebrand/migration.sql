-- Rebrand editorial and configuration values, keeping record keys, links,
-- filenames and customer-submitted conversations intact.
CREATE FUNCTION pg_temp.vipboat_rebrand(value jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
  result jsonb;
BEGIN
  CASE jsonb_typeof(value)
    WHEN 'object' THEN
      SELECT COALESCE(jsonb_object_agg(key, pg_temp.vipboat_rebrand(item)), '{}'::jsonb)
        INTO result FROM jsonb_each(value) AS entries(key, item);
      RETURN result;
    WHEN 'array' THEN
      SELECT COALESCE(jsonb_agg(pg_temp.vipboat_rebrand(item) ORDER BY position), '[]'::jsonb)
        INTO result FROM jsonb_array_elements(value) WITH ORDINALITY AS entries(item, position);
      RETURN result;
    WHEN 'string' THEN
      RETURN to_jsonb(regexp_replace(value #>> '{}',
        '(^|[^[:alnum:]_./@-])rent[ -]?marine(?=$|[^[:alnum:]_./@-])',
        '\1VipBoat', 'gi'));
    ELSE
      RETURN value;
  END CASE;
END;
$$;

WITH updated AS (
  SELECT key, pg_temp.vipboat_rebrand(payload) AS payload
  FROM vip_boat_records
  WHERE (key LIKE 'settings/%' OR key LIKE 'catalog-%' OR key LIKE 'source-catalog/%'
      OR key LIKE 'source-translation/%' OR key LIKE 'news-articles/%' OR key LIKE 'seo-pages/%'
      OR key LIKE 'vessels/%' OR key LIKE 'sailing/%' OR key LIKE 'partners/%' OR key = 'media')
    AND payload::text ~* 'rent[ -]?marine'
)
UPDATE vip_boat_records AS record
SET payload = updated.payload, revision = record.revision + 1
FROM updated
WHERE record.key = updated.key AND record.payload IS DISTINCT FROM updated.payload;
