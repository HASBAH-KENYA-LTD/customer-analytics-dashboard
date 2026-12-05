-- Schema for the map app. Safe to re-run: it creates what's missing and
-- leaves loaded data alone. Needs PostGIS and pg_trgm on the server.

CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE SCHEMA IF NOT EXISTS maps;

-- Names are compared after dropping case, punctuation and words every shop
-- name shares, so "Mama Njeri Shop Ltd" and "MAMA NJERI" score as equal.
CREATE OR REPLACE FUNCTION maps.norm_name(t text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT nullif(trim(regexp_replace(
    regexp_replace(
      regexp_replace(lower(coalesce(t, '')), '[^a-z0-9]+', ' ', 'g'),
      '\m(ltd|limited|enterprises?|shop|shops|store|stores|the|and|co|company|general|traders?|trading|agencies|ventures|investments?|kenya|k)\M',
      ' ', 'g'),
    '\s+', ' ', 'g')), '')
$$;

CREATE TABLE IF NOT EXISTS maps.customers (
  id              text PRIMARY KEY,
  code            text,
  name            text NOT NULL,
  name_norm       text,
  classification  text,
  category        text,
  sub_category    text,
  customer_type   text,
  channel         text,
  region          text,
  territory       text,
  route           text,
  location_name   text,
  account_name    text,
  supplier_name   text,
  rep_category    text,
  serviced_by     text,
  sales_rep_id    text,
  status          text,
  verification    text,
  phone           text,
  address         text,
  total_value     numeric,
  total_visits    integer,
  first_sale_at   timestamp,
  last_sale_at    timestamp,
  last_visit_at   timestamp,
  created_at      timestamp,
  lat             double precision NOT NULL,
  lng             double precision NOT NULL,
  geog            geography(Point, 4326) NOT NULL
);

CREATE TABLE IF NOT EXISTS maps.places (
  uid             text PRIMARY KEY,            -- '<source>:<source_id>'
  source          text NOT NULL CHECK (source IN ('fsq', 'osm', 'overture')),
  source_id       text NOT NULL,
  name            text,
  name_norm       text,
  category        text,
  category_detail text,
  phone           text,
  address         text,
  locality        text,
  region          text,
  confidence      double precision,
  lat             double precision NOT NULL,
  lng             double precision NOT NULL,
  geog            geography(Point, 4326) NOT NULL
);

-- One row per place: its best HASBAH customer, if any, and how sure we are.
CREATE TABLE IF NOT EXISTS maps.place_matches (
  place_uid       text PRIMARY KEY REFERENCES maps.places(uid) ON DELETE CASCADE,
  source          text NOT NULL,
  customer_id     text REFERENCES maps.customers(id) ON DELETE SET NULL,
  distance_m      double precision,
  name_sim        real,
  score           real,
  status          text NOT NULL CHECK (status IN ('matched', 'possible', 'prospect')),
  nearest_m       double precision,           -- to the nearest customer, any name
  area_region     text,                       -- that customer's region, when within 10 km
  in_area         boolean NOT NULL DEFAULT false  -- a customer within 2 km
);

-- One row per customer per source: the best place that matched it.
CREATE TABLE IF NOT EXISTS maps.customer_coverage (
  customer_id     text NOT NULL REFERENCES maps.customers(id) ON DELETE CASCADE,
  source          text NOT NULL,
  place_uid       text NOT NULL REFERENCES maps.places(uid) ON DELETE CASCADE,
  status          text NOT NULL,
  distance_m      double precision,
  name_sim        real,
  PRIMARY KEY (customer_id, source)
);

CREATE TABLE IF NOT EXISTS maps.load_log (
  loaded_at       timestamptz NOT NULL DEFAULT now(),
  customers       integer,
  places          integer,
  note            text
);

CREATE INDEX IF NOT EXISTS customers_geog_idx      ON maps.customers USING gist (geog);
CREATE INDEX IF NOT EXISTS customers_name_trgm_idx ON maps.customers USING gin (lower(name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS customers_code_idx      ON maps.customers (lower(code));
CREATE INDEX IF NOT EXISTS customers_region_idx    ON maps.customers (region);
CREATE INDEX IF NOT EXISTS places_geog_idx         ON maps.places USING gist (geog);
CREATE INDEX IF NOT EXISTS places_source_idx       ON maps.places (source);
CREATE INDEX IF NOT EXISTS places_name_trgm_idx    ON maps.places USING gin (lower(name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS place_matches_src_idx   ON maps.place_matches (source, status);
CREATE INDEX IF NOT EXISTS place_matches_cust_idx  ON maps.place_matches (customer_id);
CREATE INDEX IF NOT EXISTS coverage_source_idx     ON maps.customer_coverage (source, status);
