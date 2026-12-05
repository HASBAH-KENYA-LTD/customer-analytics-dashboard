// MapLibre loads its worker by a relative URL that bundling breaks, so the
// worker is served as a static file and set with setWorkerUrl.
import { copyFile, mkdir } from "node:fs/promises"

await mkdir("public/vendor", { recursive: true })
await copyFile("node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs", "public/vendor/maplibre-gl-worker.mjs")
