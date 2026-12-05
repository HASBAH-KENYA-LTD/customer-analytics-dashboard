import "server-only"
import pg from "pg"

pg.types.setTypeParser(pg.types.builtins.NUMERIC, (v) => (v === null ? null : Number(v)))
pg.types.setTypeParser(pg.types.builtins.INT8, (v) => (v === null ? null : Number(v)))

const globalForPg = globalThis as unknown as { pgPool?: pg.Pool }

function createPool() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new Error("DATABASE_URL is not set")
  return new pg.Pool({
    connectionString,
    max: Number(process.env.PG_POOL_MAX ?? 10),
    idleTimeoutMillis: 30_000,
    ssl: process.env.PG_SSL === "true" ? { rejectUnauthorized: false } : undefined,
  })
}

export function pool() {
  globalForPg.pgPool ??= createPool()
  return globalForPg.pgPool
}

export async function query<T extends pg.QueryResultRow>(text: string, values: unknown[] = []) {
  const { rows } = await pool().query<T>(text, values)
  return rows
}

export function regionParam(value: string | null) {
  return value && value !== "all" ? value.toUpperCase() : null
}

export function jsonError(error: unknown) {
  console.error(error)
  const message = error instanceof Error ? error.message : "Unexpected error"
  return Response.json({ error: message }, { status: 500 })
}
