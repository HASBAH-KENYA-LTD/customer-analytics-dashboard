import { createReadStream } from "node:fs"
import { stat } from "node:fs/promises"
import path from "node:path"
import { Readable } from "node:stream"
import type { NextRequest } from "next/server"

// PMTiles are read with HTTP range requests, one small slice per tile.
type Ctx = { params: Promise<{ name: string }> }

const tilesDir = path.resolve(/*turbopackIgnore: true*/ process.env.TILES_DIR ?? "data/tiles")

async function serve(request: NextRequest, ctx: Ctx, head: boolean) {
  const { name } = await ctx.params
  if (!/^[\w.-]+\.pmtiles$/.test(name)) return new Response("Not found", { status: 404 })
  const file = path.join(tilesDir, name)

  let size: number, mtime: Date
  try {
    ;({ size, mtime } = await stat(file))
  } catch {
    return new Response("Tiles not built yet. Run npm run tiles:build.", { status: 404 })
  }

  const etag = `"${size.toString(16)}-${mtime.getTime().toString(16)}"`
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Content-Type": "application/vnd.pmtiles",
    "Cache-Control": "public, max-age=300",
    ETag: etag,
  })

  const range = request.headers.get("range")
  const match = range && /^bytes=(\d*)-(\d*)$/.exec(range)
  if (range && !match) return new Response(null, { status: 416, headers })

  let start = 0
  let end = size - 1
  if (match) {
    if (match[1] === "" && match[2] !== "") {
      start = Math.max(0, size - Number(match[2]))
    } else {
      start = Number(match[1])
      if (match[2] !== "") end = Math.min(Number(match[2]), size - 1)
    }
    if (start > end || start >= size) {
      headers.set("Content-Range", `bytes */${size}`)
      return new Response(null, { status: 416, headers })
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`)
  }
  headers.set("Content-Length", String(end - start + 1))

  const status = match ? 206 : 200
  if (head) return new Response(null, { status, headers })
  const stream = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream
  return new Response(stream, { status, headers })
}

export function GET(request: NextRequest, ctx: Ctx) {
  return serve(request, ctx, false)
}

export function HEAD(request: NextRequest, ctx: Ctx) {
  return serve(request, ctx, true)
}
