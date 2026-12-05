import type { StyleSpecification } from "maplibre-gl"

// Every style here is free to use commercially: OpenFreeMap and VersaTiles serve
// OpenStreetMap vector tiles, and Esri serves the imagery.
export type BasemapGroup = "light" | "dark" | "imagery"

export type Basemap = {
  id: string
  label: string
  group: BasemapGroup
  /** Light or dark ground, which decides the colour of our own labels and halos. */
  tone: "light" | "dark"
  /** A font the style's glyph server has, for our customer and place labels. */
  font: string[]
  style: string | StyleSpecification
}

const OFM = "https://tiles.openfreemap.org/styles"
const VT = "https://tiles.versatiles.org/assets/styles"
const OFM_FONT = ["Noto Sans Regular"]
const VT_FONT = ["noto_sans_regular"]

const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services"
const esri = (path: string, attribution?: string) => ({
  type: "raster" as const,
  tiles: [`${ESRI}/${path}/MapServer/tile/{z}/{y}/{x}`],
  tileSize: 256,
  // Esri imagery over Kenya mostly stops at z18; above that it serves "Map data not yet
  // available" placeholders, so stop requesting there and let MapLibre enlarge z18.
  maxzoom: 18,
  ...(attribution ? { attribution } : {}),
})
const IMAGERY_CREDIT = "Imagery © Esri, Maxar, Earthstar Geographics"

const satellite = (labels: boolean): StyleSpecification => ({
  version: 8,
  glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
  sources: {
    imagery: esri("World_Imagery", IMAGERY_CREDIT),
    ...(labels
      ? {
          roads: esri("Reference/World_Transportation"),
          places: esri("Reference/World_Boundaries_and_Places", "Labels © Esri"),
        }
      : {}),
  },
  layers: [
    { id: "imagery", type: "raster", source: "imagery" },
    ...(labels
      ? [
          { id: "roads", type: "raster" as const, source: "roads", paint: { "raster-opacity": 0.85 } },
          { id: "places", type: "raster" as const, source: "places" },
        ]
      : []),
  ],
})

export const BASEMAPS: Basemap[] = [
  { id: "clean", label: "Clean", group: "light", tone: "light", font: OFM_FONT, style: `${OFM}/positron` },
  { id: "streets", label: "Streets", group: "light", tone: "light", font: OFM_FONT, style: `${OFM}/liberty` },
  { id: "bright", label: "Bright", group: "light", tone: "light", font: OFM_FONT, style: `${OFM}/bright` },
  { id: "colourful", label: "Colourful", group: "light", tone: "light", font: VT_FONT, style: `${VT}/colorful/style.json` },
  { id: "soft", label: "Soft", group: "light", tone: "light", font: VT_FONT, style: `${VT}/muted/style.json` },
  { id: "grey", label: "Grey", group: "light", tone: "light", font: VT_FONT, style: `${VT}/gray/style.json` },

  { id: "night", label: "Night", group: "dark", tone: "dark", font: OFM_FONT, style: `${OFM}/dark` },
  { id: "fiord", label: "Fiord", group: "dark", tone: "dark", font: OFM_FONT, style: `${OFM}/fiord` },
  { id: "colourful-dark", label: "Colourful", group: "dark", tone: "dark", font: VT_FONT, style: `${VT}/colorful-dark/style.json` },
  { id: "grey-dark", label: "Grey", group: "dark", tone: "dark", font: VT_FONT, style: `${VT}/gray-dark/style.json` },

  { id: "satellite", label: "Satellite", group: "imagery", tone: "dark", font: OFM_FONT, style: satellite(false) },
  { id: "hybrid", label: "Hybrid", group: "imagery", tone: "dark", font: OFM_FONT, style: satellite(true) },
]

export const BASEMAP_GROUPS: { id: BasemapGroup; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
  { id: "imagery", label: "Satellite" },
]

export const DEFAULT_BASEMAPS = { light: "clean", dark: "night" } as const

export function getBasemap(id: string): Basemap {
  return BASEMAPS.find((b) => b.id === id) ?? BASEMAPS[0]
}
