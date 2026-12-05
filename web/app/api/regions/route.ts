import { connection } from "next/server"
import { jsonError, query } from "@/lib/db"
import type { RegionBounds } from "@/lib/types"

// The area each sales region's customers cover, used to frame the map when a region
// is picked. The outer 2% on each side is trimmed so a few mis-placed customers
// don't stretch the view across the country.
export async function GET() {
  await connection()
  try {
    const rows = await query<{ region: string; customers: number; w: number; s: number; e: number; n: number }>(
      `SELECT region, count(*)::int AS customers,
              percentile_cont(0.02) WITHIN GROUP (ORDER BY lng) AS w,
              percentile_cont(0.02) WITHIN GROUP (ORDER BY lat) AS s,
              percentile_cont(0.98) WITHIN GROUP (ORDER BY lng) AS e,
              percentile_cont(0.98) WITHIN GROUP (ORDER BY lat) AS n
       FROM maps.customers
       WHERE region IS NOT NULL
       GROUP BY region`,
    )
    const regions: RegionBounds[] = rows.map((r) => ({
      region: r.region,
      customers: r.customers,
      bounds: [
        [r.w, r.s],
        [r.e, r.n],
      ],
    }))
    return Response.json({ regions })
  } catch (error) {
    return jsonError(error)
  }
}
