// Loads HASBAH customers and the three Kenya place sources into Postgres,
// then pairs places with customers (db/match.sql).
//
//   npm run db:load              load everything, then match
//   npm run db:match             only re-run the matching (db/match.sql)
//
// Reads DATABASE_URL, and either DUCKDB_PATH (a .duckdb file holding the
// tables) or PARQUET_DIR (a folder of <table>.parquet exports).

import { readFile } from "node:fs/promises"
import path from "node:path"
import { DuckDBInstance } from "@duckdb/node-api"
import { config } from "dotenv"
import pg from "pg"

config({ path: [".env.local", ".env"], quiet: true })

const DATABASE_URL = required("DATABASE_URL")
const DUCKDB_PATH = process.env.DUCKDB_PATH
const PARQUET_DIR = process.env.PARQUET_DIR ?? "../../../DATABASE/DUCK_DB_DATA/data"
const root = process.cwd()

const matchOnly = process.argv.includes("--match-only")

const KENYA = "lat BETWEEN -5 AND 5.5 AND lng BETWEEN 33.5 AND 42.5"

function required(name: string): string {
  const value = process.env[name]
  if (!value) {
    console.error(`${name} is not set. Copy .env.example to .env.local and fill it in.`)
    process.exit(1)
  }
  return value
}

function table(name: string): string {
  if (DUCKDB_PATH) return `src.${name}`
  const file = path.resolve(root, PARQUET_DIR, `${name}.parquet`).replaceAll("\\", "/")
  return `read_parquet('${file.replaceAll("'", "''")}')`
}

async function ensureDatabase() {
  const url = new URL(DATABASE_URL)
  const client = new pg.Client({ connectionString: DATABASE_URL })
  try {
    await client.connect()
    await client.end()
  } catch (error) {
    if ((error as { code?: string }).code !== "3D000") throw error
    const dbName = decodeURIComponent(url.pathname.slice(1))
    url.pathname = "/postgres"
    const admin = new pg.Client({ connectionString: url.toString() })
    await admin.connect()
    await admin.query(`CREATE DATABASE ${pg.escapeIdentifier(dbName)}`)
    await admin.end()
    console.log(`Created database ${dbName}`)
  }
}

const customersSql = () => `
  SELECT * FROM (
    SELECT
      "Id"                                  AS id,
      nullif(trim("CUSTOMER CODE"), '')     AS code,
      coalesce(nullif(trim("CUSTOMER NAME"), ''), 'Unnamed customer') AS name,
      "CLASSIFICATION"                      AS classification,
      "CUSTOMER CATEGORY"                   AS category,
      "SUB CATEGORY"                        AS sub_category,
      "CUSTOMER TYPE"                       AS customer_type,
      "CHANNEL"                             AS channel,
      "REGION NAME"                         AS region,
      "TERRITORY NAME"                      AS territory,
      "ROUTE NAME"                          AS route,
      "LOCATION NAME"                       AS location_name,
      "ACCOUNT NAME"                        AS account_name,
      "SUPPLIER NAME"                       AS supplier_name,
      "REP CATEGORY"                        AS rep_category,
      "SERVICED BY"                         AS serviced_by,
      "SALES REP ID"                        AS sales_rep_id,
      "STATUS"                              AS status,
      "VERIFICATION"                        AS verification,
      "PHONE NUMBER"                        AS phone,
      "ADDRESS"                             AS address,
      TRY_CAST("TOTAL VALUE" AS DOUBLE)     AS total_value,
      TRY_CAST("TOTAL VISITS" AS INTEGER)   AS total_visits,
      try_strptime("FIRST SALE DATE", '%m/%d/%Y %H:%M') AS first_sale_at,
      try_strptime("LAST SALE DATE",  '%m/%d/%Y %H:%M') AS last_sale_at,
      try_strptime("LAST VISIT DATE", '%m/%d/%Y %H:%M') AS last_visit_at,
      try_strptime("DATE CREATED",    '%m/%d/%Y %H:%M') AS created_at,
      TRY_CAST("LATITUDE" AS DOUBLE)        AS lat,
      TRY_CAST("LONGITUDE" AS DOUBLE)       AS lng
    FROM ${table("hasbah_customers")}
    WHERE "Id" IS NOT NULL
  ) WHERE ${KENYA}
  QUALIFY row_number() OVER (PARTITION BY id ORDER BY last_sale_at DESC NULLS LAST) = 1`

const placesSql = () => `
  SELECT * FROM (
    SELECT 'fsq' AS source, fsq_place_id AS source_id, name,
           nullif(split_part(category_main, ' > ', -1), '') AS category,
           category_main AS category_detail,
           phone, address, locality, region, NULL::DOUBLE AS confidence,
           latitude AS lat, longitude AS lng
    FROM ${table("fsq_places_kenya")}
    UNION ALL
    SELECT 'osm', osm_id, name,
           replace(coalesce(shop_type, shop, amenity), '_', ' '),
           nullif(concat_ws(' · ', shop, amenity, brand), ''),
           phone, nullif(concat_ws(', ', street, suburb), ''), suburb, NULL, NULL,
           latitude, longitude
    FROM ${table("osm_places_kenya")}
    UNION ALL
    SELECT 'overture', overture_id, store_name,
           replace(coalesce(basic_category, category), '_', ' '),
           array_to_string(hierarchy, ' > '),
           phone, address, locality, NULL, confidence,
           latitude, longitude
    FROM ${table("overture_places_kenya")}
  ) WHERE source_id IS NOT NULL AND ${KENYA}
  QUALIFY row_number() OVER (PARTITION BY source, source_id) = 1`

async function stage() {
  const duck = await DuckDBInstance.create(":memory:")
  const db = await duck.connect()
  try {
    await db.run("INSTALL postgres; LOAD postgres;")
    if (DUCKDB_PATH) {
      await db.run(`ATTACH '${path.resolve(root, DUCKDB_PATH).replaceAll("'", "''")}' AS src (READ_ONLY)`)
    }
    await db.run(`ATTACH '${DATABASE_URL.replaceAll("'", "''")}' AS pg (TYPE postgres)`)
    for (const [name, sql] of [["stg_customers", customersSql()], ["stg_places", placesSql()]]) {
      await db.run(`DROP TABLE IF EXISTS pg.maps.${name}`)
      await db.run(`CREATE TABLE pg.maps.${name} AS ${sql}`)
      const count = await db.runAndReadAll(`SELECT count(*)::INTEGER AS n FROM pg.maps.${name}`)
      console.log(`  ${name}: ${count.getRowObjects()[0].n} rows`)
    }
  } finally {
    db.closeSync()
    duck.closeSync()
  }
}

const promoteSql = `
BEGIN;
TRUNCATE maps.customers, maps.places CASCADE;

INSERT INTO maps.customers
SELECT id, code, name, maps.norm_name(name), classification, category, sub_category,
       customer_type, channel, region, territory, route, location_name, account_name,
       supplier_name, rep_category, serviced_by, sales_rep_id, status, verification,
       phone, address, total_value, total_visits, first_sale_at, last_sale_at,
       last_visit_at, created_at, lat, lng,
       ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
FROM maps.stg_customers;

INSERT INTO maps.places
SELECT source || ':' || source_id, source, source_id, name, maps.norm_name(name),
       category, category_detail, phone, address, locality, region, confidence, lat, lng,
       ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography
FROM maps.stg_places;

DROP TABLE maps.stg_customers, maps.stg_places;
COMMIT;
ANALYZE maps.customers;
ANALYZE maps.places;`

async function main() {
  const started = performance.now()
  const elapsed = () => `${((performance.now() - started) / 1000).toFixed(1)}s`

  await ensureDatabase()
  const client = new pg.Client({ connectionString: DATABASE_URL })
  await client.connect()
  try {
    console.log("Applying schema…")
    await client.query(await readFile(path.join(root, "db/schema.sql"), "utf8"))

    if (!matchOnly) {
      console.log(`Staging from ${DUCKDB_PATH ? DUCKDB_PATH : PARQUET_DIR}…`)
      await stage()

      console.log(`Building tables… (${elapsed()})`)
      await client.query(promoteSql)
    }

    console.log(`Matching places to customers… (${elapsed()})`)
    await client.query(await readFile(path.join(root, "db/match.sql"), "utf8"))

    const { rows } = await client.query<{ customers: number; places: number }>(
      `INSERT INTO maps.load_log (customers, places, note)
       SELECT (SELECT count(*) FROM maps.customers), (SELECT count(*) FROM maps.places), $1
       RETURNING customers, places`,
      [matchOnly ? "rematch" : DUCKDB_PATH ? `duckdb:${path.basename(DUCKDB_PATH)}` : "parquet"],
    )
    const summary = await client.query(
      `SELECT source, status, count(*)::int AS n FROM maps.place_matches GROUP BY 1, 2 ORDER BY 1, 2`,
    )
    console.log(`Loaded ${rows[0].customers} customers and ${rows[0].places} places in ${elapsed()}`)
    console.table(summary.rows)
  } finally {
    await client.end()
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
