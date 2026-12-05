# HASBAH Customer Map

A map of HASBAH customers compared with Foursquare, OpenStreetMap and Overture
places across Kenya. Pick a source to see which of its places are already
HASBAH customers, which might be, and which are prospects.

Built with Next.js 16, shadcn/ui on UI SDK, MapLibre GL and PMTiles, reading
from Postgres with PostGIS. Directions are routed in the app through an OSRM
server.

## How it fits together

```
DuckDB / parquet ──npm run db:load──▶ Postgres (schema maps) ──npm run tiles:build──▶ data/tiles/hasbah.pmtiles
                                          │                                                 │
                                          └── /api/* (stats, search, details, CSV) ◀── app ──┘ /tiles/hasbah.pmtiles
```

- **Postgres** holds customers, places and the match results. The app queries it
  through `DATABASE_URL`, so the same code runs against your local Postgres and
  the server's.
- **PMTiles** holds every point as vector tiles in one file. The map reads only
  the bytes for the tiles in view, which keeps it fast with ~220,000 points.
- **Matching** (`db/match.sql`) pairs each place with its best customer within
  100 m, ranked mostly by name similarity:

  | Status    | Rule                                                                 |
  |-----------|----------------------------------------------------------------------|
  | matched   | similar name within 50 m, loosely similar within 15 m, or a near-identical name within 100 m |
  | possible  | somewhat similar name within 100 m, or faintly similar within 10 m   |
  | prospect  | everything else                                                      |

## Requirements

- Node.js 20.9 or newer
- PostgreSQL with the **PostGIS** and **pg_trgm** extensions
- [tippecanoe](https://github.com/felt/tippecanoe) 2.x to build tiles. On Windows
  it runs inside WSL (`sudo apt install tippecanoe` in Ubuntu).

## Set up

```bash
npm install
cp .env.example .env.local     # on the server: .env
# edit DATABASE_URL, and PARQUET_DIR or DUCKDB_PATH
npm run db:load                # creates the database if needed, loads, matches (~2 min)
npm run tiles:build            # writes data/tiles/hasbah.pmtiles (~1 min)
npm run dev                    # http://localhost:3000
```

`db:load` reads either a folder of parquet exports (`PARQUET_DIR`) or the DuckDB
file itself (`DUCKDB_PATH`). DuckDB can't open the file while DataGrip holds it,
so the parquet route is the default.

## Refresh the data

| Changed                         | Run                                    |
|---------------------------------|----------------------------------------|
| New customer or place exports   | `npm run data:refresh` (load + tiles)  |
| Only the matching rules         | `npm run db:match && npm run tiles:build` |

The tiles carry each point's match status, so rebuild them after any reload or
rematch. The app picks up the new file without a restart.

## Deploy to a server

1. Install Postgres with PostGIS and pg_trgm, Node.js, and tippecanoe
   (`apt install postgresql-16-postgis-3 tippecanoe` on Ubuntu).
2. Copy the `web/` folder, then `npm ci`.
3. Create `.env` with the server's `DATABASE_URL` (set `PG_SSL=true` if needed).
4. Load the data on the server with `npm run data:refresh`, or restore a dump of
   the `maps` schema from your machine:

   ```bash
   pg_dump --schema=maps -Fc "$LOCAL_DATABASE_URL" > maps.dump
   pg_restore --no-owner -d "$SERVER_DATABASE_URL" maps.dump
   ```

   and copy `data/tiles/hasbah.pmtiles` across.
5. `npm run build && npm start` (port 3000; `-p` to change), behind nginx or
   as a systemd service.

### Directions

`/api/route` asks an OSRM server for driving, walking and cycling routes. By
default it uses the public OpenStreetMap service at routing.openstreetmap.de,
which is fine for light use. For regular use, run your own OSRM with the Kenya
extract from Geofabrik and set `ROUTING_URL` (see `.env.example`).

"Your location" needs HTTPS on the server, because browsers only share location
with secure pages (localhost is exempt).

### Map styles

The map style button at the bottom left offers six light styles, four dark ones,
and Satellite and Hybrid imagery (`lib/basemaps.ts`). Light and dark mode each
remember their own choice in the browser, and picking a light or dark style also
switches the app to that theme. The styles come from OpenFreeMap and VersaTiles,
the imagery from Esri. All are free and need no key. The previews in
`public/basemaps/` are screenshots of central Nairobi; retake them if you add a
style.

Tiles are served by `/tiles/[name]` from `TILES_DIR` with HTTP range support.
To serve them from nginx or a CDN instead, set `NEXT_PUBLIC_TILES_URL` before
building.

## Project layout

| Path                       | What it is                                              |
|----------------------------|---------------------------------------------------------|
| `app/page.tsx`             | The single map page                                     |
| `app/api/*`                | Stats, search, details, prospect CSV, routes, load info |
| `app/tiles/[name]`         | Serves PMTiles with range requests                      |
| `components/map-view.tsx`  | MapLibre map, layers, filters, route, hover and click   |
| `components/map-controls.tsx` | Source and filter chips, region, theme switch        |
| `components/basemap-picker.tsx` | Map style picker; the styles are in `lib/basemaps.ts` |
| `components/*-panel.tsx`   | Side panel: overview, details and directions            |
| `components/ui/`           | shadcn components (`npx shadcn@latest add <name>`)      |
| `db/schema.sql`            | Tables, indexes and the name normaliser                 |
| `db/match.sql`             | Place-to-customer matching                              |
| `scripts/load-data.ts`     | DuckDB/parquet → Postgres loader                        |
| `scripts/build-tiles.ts`   | Postgres → PMTiles                                      |

The MapLibre worker is copied to `public/vendor/` before `dev` and `build`,
because bundling breaks the relative URL MapLibre loads it from.
