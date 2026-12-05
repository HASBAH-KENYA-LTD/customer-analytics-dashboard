import type { NextRequest } from "next/server"
import { jsonError, query, regionParam } from "@/lib/db"
import { isSource } from "@/lib/sources"

const COLUMNS = [
  "source", "source_id", "name", "category", "phone", "address", "locality",
  "area_region", "nearest_customer_m", "lat", "lng",
] as const

function csvCell(value: unknown) {
  if (value === null || value === undefined) return ""
  const text = String(value)
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const source = params.get("source")
  if (!isSource(source)) return Response.json({ error: "Unknown source" }, { status: 400 })
  const region = regionParam(params.get("region"))
  try {
    const rows = await query<Record<(typeof COLUMNS)[number], unknown>>(
      `SELECT p.source, p.source_id, p.name, p.category, p.phone, p.address, p.locality,
              m.area_region, round(m.nearest_m)::int AS nearest_customer_m,
              round(p.lat::numeric, 6) AS lat, round(p.lng::numeric, 6) AS lng
       FROM maps.place_matches m
       JOIN maps.places p ON p.uid = m.place_uid
       WHERE m.source = $1 AND m.status = 'prospect'
         AND ($2::text IS NULL OR m.area_region = $2) AND (NOT $3 OR m.in_area)
       ORDER BY m.area_region, p.category, p.name`,
      [source, region, params.get("area") === "1"],
    )
    const body = [COLUMNS.join(","), ...rows.map((r) => COLUMNS.map((c) => csvCell(r[c])).join(","))].join("\r\n")
    const name = `prospects_${source}${region ? `_${region.toLowerCase()}` : ""}.csv`
    return new Response(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${name}"`,
      },
    })
  } catch (error) {
    return jsonError(error)
  }
}
