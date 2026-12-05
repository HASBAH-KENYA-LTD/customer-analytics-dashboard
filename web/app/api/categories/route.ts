import type { NextRequest } from "next/server"
import { jsonError, query, regionParam } from "@/lib/db"
import { isSource } from "@/lib/sources"

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const source = params.get("source")
  if (!isSource(source)) return Response.json({ error: "Unknown source" }, { status: 400 })
  try {
    const rows = await query<{ category: string; n: number }>(
      `SELECT coalesce(initcap(p.category), 'Uncategorised') AS category, count(*)::int AS n
       FROM maps.place_matches m
       JOIN maps.places p ON p.uid = m.place_uid
       WHERE m.source = $1 AND m.status = 'prospect'
         AND ($2::text IS NULL OR m.area_region = $2) AND (NOT $3 OR m.in_area)
       GROUP BY 1 ORDER BY 2 DESC LIMIT 8`,
      [source, regionParam(params.get("region")), params.get("area") === "1"],
    )
    return Response.json({ categories: rows }, { headers: { "Cache-Control": "private, max-age=60" } })
  } catch (error) {
    return jsonError(error)
  }
}
