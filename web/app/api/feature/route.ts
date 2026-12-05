import type { NextRequest } from "next/server"
import { jsonError, query } from "@/lib/db"

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const kind = params.get("kind")
  const id = params.get("id")
  if (!id || (kind !== "place" && kind !== "customer")) {
    return Response.json({ error: "kind and id are required" }, { status: 400 })
  }
  try {
    if (kind === "place") {
      const rows = await query(
        `SELECT p.uid AS id, p.source, p.source_id, p.name, p.category, p.category_detail,
                p.phone, p.address, p.locality, p.region, p.confidence, p.lat, p.lng,
                m.status, m.distance_m, m.name_sim, m.score, m.nearest_m, m.area_region, m.in_area,
                CASE WHEN c.id IS NULL THEN NULL ELSE json_build_object(
                  'id', c.id, 'name', c.name, 'code', c.code, 'category', c.category,
                  'region', c.region, 'route', c.route, 'lat', c.lat, 'lng', c.lng) END AS customer
         FROM maps.places p
         JOIN maps.place_matches m ON m.place_uid = p.uid
         LEFT JOIN maps.customers c ON c.id = m.customer_id
         WHERE p.uid = $1`,
        [id],
      )
      if (!rows[0]) return Response.json({ error: "Not found" }, { status: 404 })
      return Response.json({ kind, ...rows[0] })
    }

    const [rows, coverage] = await Promise.all([
      query(
        `SELECT id, code, name, classification, category, sub_category, customer_type, channel,
                region, territory, route, location_name, rep_category, serviced_by, status,
                verification, phone, address, total_value, total_visits, first_sale_at,
                last_sale_at, last_visit_at, created_at, lat, lng
         FROM maps.customers WHERE id = $1`,
        [id],
      ),
      query(
        `SELECT cc.source, cc.status, cc.distance_m, cc.name_sim,
                p.uid AS id, p.name, p.category, p.lat, p.lng
         FROM maps.customer_coverage cc
         JOIN maps.places p ON p.uid = cc.place_uid
         WHERE cc.customer_id = $1`,
        [id],
      ),
    ])
    if (!rows[0]) return Response.json({ error: "Not found" }, { status: 404 })
    return Response.json({ kind, ...rows[0], coverage })
  } catch (error) {
    return jsonError(error)
  }
}
