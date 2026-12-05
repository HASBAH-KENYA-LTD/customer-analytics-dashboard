import type { NextRequest } from "next/server"
import { jsonError, query, regionParam } from "@/lib/db"

type PlaceRow = { source: string; total: number; matched: number; possible: number; prospect: number }
type CoverageRow = { source: string; matched: number; possible: number }

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const region = regionParam(params.get("region"))
  const areaOnly = params.get("area") === "1"
  try {
    const [places, coverage, customers] = await Promise.all([
      query<PlaceRow>(
        `SELECT source,
                count(*)::int AS total,
                count(*) FILTER (WHERE status = 'matched')::int  AS matched,
                count(*) FILTER (WHERE status = 'possible')::int AS possible,
                count(*) FILTER (WHERE status = 'prospect')::int AS prospect
         FROM maps.place_matches
         WHERE ($1::text IS NULL OR area_region = $1) AND (NOT $2 OR in_area)
         GROUP BY source`,
        [region, areaOnly],
      ),
      query<CoverageRow>(
        `SELECT cc.source,
                count(*) FILTER (WHERE cc.status = 'matched')::int  AS matched,
                count(*) FILTER (WHERE cc.status = 'possible')::int AS possible
         FROM maps.customer_coverage cc
         JOIN maps.customers c ON c.id = cc.customer_id
         WHERE ($1::text IS NULL OR c.region = $1)
         GROUP BY cc.source`,
        [region],
      ),
      query<{ total: number }>(
        `SELECT count(*)::int AS total FROM maps.customers WHERE ($1::text IS NULL OR region = $1)`,
        [region],
      ),
    ])
    const sources = ["fsq", "osm", "overture"].map((source) => {
      const p = places.find((r) => r.source === source)
      const c = coverage.find((r) => r.source === source)
      return {
        source,
        places: p?.total ?? 0,
        matched: p?.matched ?? 0,
        possible: p?.possible ?? 0,
        prospect: p?.prospect ?? 0,
        customersMatched: c?.matched ?? 0,
        customersPossible: c?.possible ?? 0,
      }
    })
    return Response.json(
      { customers: customers[0]?.total ?? 0, sources },
      { headers: { "Cache-Control": "private, max-age=60" } },
    )
  } catch (error) {
    return jsonError(error)
  }
}
