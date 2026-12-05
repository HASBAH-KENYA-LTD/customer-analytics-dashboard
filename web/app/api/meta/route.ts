import { jsonError, query } from "@/lib/db"
import { connection } from "next/server"

export async function GET() {
  await connection()
  try {
    const rows = await query<{ loaded_at: string; customers: number; places: number }>(
      `SELECT loaded_at, customers, places FROM maps.load_log ORDER BY loaded_at DESC LIMIT 1`,
    )
    return Response.json(rows[0] ?? null)
  } catch (error) {
    return jsonError(error)
  }
}
