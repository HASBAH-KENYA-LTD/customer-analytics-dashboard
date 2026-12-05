-- Pairs every place with its best HASBAH customer. Re-run after loading new
-- customers or places; it rebuilds maps.place_matches and maps.customer_coverage.
--
--   matched   within 50 m with a similar name, within 15 m with a loosely
--             similar one, or a near-identical name within 100 m
--   possible  a somewhat similar name within 100 m, or a faintly similar one
--             within 10 m: worth a look
--   prospect  everything else, including places that merely sit next to a
--             customer with an unrelated name
--
-- The best candidate is ranked mostly by name, so a similarly named customer
-- 80 m away wins over an unrelated neighbour 2 m away.

BEGIN;

TRUNCATE maps.customer_coverage, maps.place_matches;

INSERT INTO maps.place_matches
  (place_uid, source, customer_id, distance_m, name_sim, score, status, nearest_m, area_region, in_area)
SELECT
  p.uid,
  p.source,
  CASE WHEN st.status = 'prospect' THEN NULL ELSE best.id END,
  CASE WHEN st.status = 'prospect' THEN NULL ELSE best.d END,
  CASE WHEN st.status = 'prospect' THEN NULL ELSE best.s END,
  CASE WHEN st.status = 'prospect' THEN NULL ELSE best.score END,
  st.status,
  near.d,
  CASE WHEN near.d <= 10000 THEN near.region END,
  coalesce(near.d <= 2000, false)
FROM maps.places p
LEFT JOIN LATERAL (
  SELECT c.id, x.d, x.s, (x.s * 0.8 + (1 - x.d / 100) * 0.2)::real AS score
  FROM maps.customers c
  CROSS JOIN LATERAL (
    SELECT ST_Distance(c.geog, p.geog) AS d,
           CASE WHEN p.name_norm IS NULL OR c.name_norm IS NULL THEN 0
                ELSE similarity(c.name_norm, p.name_norm) END AS s
  ) x
  WHERE ST_DWithin(c.geog, p.geog, 100)
  ORDER BY score DESC
  LIMIT 1
) best ON true
LEFT JOIN LATERAL (
  SELECT c.region, ST_Distance(c.geog, p.geog) AS d
  FROM maps.customers c
  ORDER BY c.geog <-> p.geog
  LIMIT 1
) near ON true
CROSS JOIN LATERAL (
  SELECT CASE
    WHEN best.id IS NULL THEN 'prospect'
    WHEN (best.d <= 50 AND best.s >= 0.4)
      OR (best.d <= 15 AND best.s >= 0.3)
      OR (best.s >= 0.7) THEN 'matched'
    WHEN best.s >= 0.25 OR (best.d <= 10 AND best.s >= 0.1) THEN 'possible'
    ELSE 'prospect'
  END AS status
) st;

INSERT INTO maps.customer_coverage (customer_id, source, place_uid, status, distance_m, name_sim)
SELECT DISTINCT ON (customer_id, source)
  customer_id, source, place_uid, status, distance_m, name_sim
FROM maps.place_matches
WHERE customer_id IS NOT NULL
ORDER BY customer_id, source, (status = 'matched') DESC, score DESC;

COMMIT;

ANALYZE maps.place_matches;
ANALYZE maps.customer_coverage;
