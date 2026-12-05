import type { NextRequest } from "next/server"
import { jsonError, query } from "@/lib/db"
import { isSource } from "@/lib/sources"
import type { SearchResult } from "@/lib/types"

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (m) => `\\${m}`)

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const q = (params.get("q") ?? "").trim().toLowerCase().slice(0, 80)
  const source = params.get("source")
  if (q.length < 2) return Response.json({ results: [] })
  // Every word has to appear in the name, in any order, so "naivas bungoma"
  // finds "NAIVAS LIMITED - BUNGOMA".
  const words = q.split(/[^\p{L}\p{N}&']+/u).filter(Boolean).slice(0, 6)
  if (!words.length) return Response.json({ results: [] })
  const likes = words.map((word) => `%${escapeLike(word)}%`)
  try {
    const [customers, places] = await Promise.all([
      query<SearchResult>(
        `SELECT 'customer' AS kind, id, name,
                concat_ws(' · ', code, initcap(region), initcap(category)) AS detail, lat, lng
         FROM maps.customers
         WHERE lower(name) LIKE ALL ($1::text[]) OR lower(code) = $2
         ORDER BY lower(code) = $2 DESC, lower(name) ~ ('\\m' || $3) DESC, word_similarity($2, lower(name)) DESC, length(name)
         LIMIT 6`,
        [likes, q, words[0].replace(/[^a-z0-9]/g, "")],
      ),
      isSource(source)
        ? query<SearchResult>(
            `SELECT 'place' AS kind, p.uid AS id, p.name,
                    concat_ws(' · ', p.category, p.locality) AS detail, m.status, p.lat, p.lng
             FROM maps.places p
             JOIN maps.place_matches m ON m.place_uid = p.uid
             WHERE p.source = $3 AND lower(p.name) LIKE ALL ($1::text[])
             ORDER BY word_similarity($2, lower(p.name)) DESC, length(p.name)
             LIMIT 6`,
            [likes, q, source],
          )
        : Promise.resolve([]),
    ])
    return Response.json({ results: [...customers, ...places] })
  } catch (error) {
    return jsonError(error)
  }
}
