// Builds the map's vector tiles from Postgres into one PMTiles file.
//
//   npm run tiles:build
//
// Needs tippecanoe: on Windows it runs inside WSL, on Linux it runs directly.
// Layers: places_fsq, places_osm, places_overture and customers.

import { spawn } from "node:child_process"
import { createWriteStream } from "node:fs"
import { mkdir, rename, rm, stat } from "node:fs/promises"
import path from "node:path"
import { finished } from "node:stream/promises"
import { config } from "dotenv"
import pg from "pg"

config({ path: [".env.local", ".env"], quiet: true })

const SOURCES = ["fsq", "osm", "overture"] as const
const root = process.cwd()
const tilesDir = path.resolve(root, process.env.TILES_DIR ?? "data/tiles")
const workDir = path.resolve(root, ".tiles-build")
const STATUS_CODE = { matched: "m", possible: "p", prospect: "x" } as const

type Row = Record<string, unknown> & { lng: number; lat: number }

async function writeLayer(file: string, rows: Row[], props: (row: Row) => object) {
  const out = createWriteStream(file)
  for (const row of rows) {
    const feature = {
      type: "Feature",
      geometry: { type: "Point", coordinates: [+row.lng.toFixed(6), +row.lat.toFixed(6)] },
      properties: props(row),
    }
    if (!out.write(JSON.stringify(feature) + "\n")) {
      await new Promise<void>((resolve) => out.once("drain", () => resolve()))
    }
  }
  out.end()
  await finished(out)
}

function toWslPath(p: string) {
  return p.replace(/^([A-Za-z]):/, (_, drive: string) => `/mnt/${drive.toLowerCase()}`).replaceAll("\\", "/")
}

function run(command: string, args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit" })
    child.on("error", reject)
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${command} exited with ${code}`))))
  })
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) throw new Error("DATABASE_URL is not set")

  await rm(workDir, { recursive: true, force: true })
  await mkdir(workDir, { recursive: true })
  await mkdir(tilesDir, { recursive: true })

  const client = new pg.Client({ connectionString: databaseUrl })
  await client.connect()
  const layers: string[] = []
  try {
    const customers = await client.query<Row>(`
      SELECT c.id, c.name, c.channel, c.category, c.region, c.lng, c.lat,
             coalesce(max(CASE WHEN cc.source = 'fsq'      THEN CASE cc.status WHEN 'matched' THEN 2 ELSE 1 END END), 0) AS cf,
             coalesce(max(CASE WHEN cc.source = 'osm'      THEN CASE cc.status WHEN 'matched' THEN 2 ELSE 1 END END), 0) AS co,
             coalesce(max(CASE WHEN cc.source = 'overture' THEN CASE cc.status WHEN 'matched' THEN 2 ELSE 1 END END), 0) AS cv
      FROM maps.customers c
      LEFT JOIN maps.customer_coverage cc ON cc.customer_id = c.id
      GROUP BY c.id`)
    const customersFile = path.join(workDir, "customers.ndjson")
    await writeLayer(customersFile, customers.rows, (r) => ({
      id: r.id, n: r.name, ch: r.channel ?? "", k: r.category ?? "", r: r.region ?? "",
      cf: r.cf, co: r.co, cv: r.cv,
    }))
    layers.push(`customers:${customersFile}`)
    console.log(`customers: ${customers.rowCount}`)

    for (const source of SOURCES) {
      const places = await client.query<Row>(
        `SELECT p.uid, p.name, p.category, p.lng, p.lat, m.status, m.in_area, m.area_region
         FROM maps.places p JOIN maps.place_matches m ON m.place_uid = p.uid
         WHERE p.source = $1`,
        [source],
      )
      const file = path.join(workDir, `places_${source}.ndjson`)
      await writeLayer(file, places.rows, (r) => ({
        id: r.uid, n: r.name ?? "", c: r.category ?? "",
        st: STATUS_CODE[r.status as keyof typeof STATUS_CODE],
        a: r.in_area ? 1 : 0, r: r.area_region ?? "",
      }))
      layers.push(`places_${source}:${file}`)
      console.log(`places_${source}: ${places.rowCount}`)
    }
  } finally {
    await client.end()
  }

  const next = path.join(tilesDir, "hasbah.next.pmtiles")
  const final = path.join(tilesDir, "hasbah.pmtiles")
  const onWindows = process.platform === "win32"
  const tippecanoe = process.env.TIPPECANOE ?? "tippecanoe"
  const args = (output: string, file: (p: string) => string) => [
    "-o", output, "--force",
    "-n", "HASBAH customers and Kenya places",
    "-Z4", "-z15", "-r1",
    "--drop-densest-as-needed", "--extend-zooms-if-still-dropping",
    "--quiet",
    ...layers.flatMap((layer) => {
      const [name, path] = [layer.slice(0, layer.indexOf(":")), layer.slice(layer.indexOf(":") + 1)]
      return ["-L", `${name}:${file(path)}`]
    }),
  ]
  console.log("Running tippecanoe…")
  if (onWindows) {
    // tippecanoe's temp database crawls on /mnt/c, so it works inside WSL's
    // own filesystem and only the finished file crosses back.
    const quote = (s: string) => `'${s.replaceAll("'", `'\\''`)}'`
    const scratch = "/tmp/hasbah-tiles"
    const inner = (p: string) => `${scratch}/${path.basename(p)}`
    const script = [
      `rm -rf ${scratch} && mkdir -p ${scratch}`,
      ...layers.map((l) => `cp ${quote(toWslPath(l.slice(l.indexOf(":") + 1)))} ${scratch}/`),
      [tippecanoe, ...args(`${scratch}/out.pmtiles`, inner)].map(quote).join(" "),
      `cp ${scratch}/out.pmtiles ${quote(toWslPath(next))}`,
      `rm -rf ${scratch}`,
    ].join(" && ")
    const distro = process.env.TIPPECANOE_WSL_DISTRO
    await run("wsl", [...(distro ? ["-d", distro] : []), "--", "bash", "-c", script])
  } else {
    await run(tippecanoe, args(next, (p) => p))
  }

  await rename(next, final)
  await rm(workDir, { recursive: true, force: true })
  const { size } = await stat(final)
  console.log(`Wrote ${path.relative(root, final)} (${(size / 1024 / 1024).toFixed(1)} MB)`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
