"use client"

import "maplibre-gl/dist/maplibre-gl.css"
import type {
  ExpressionSpecification,
  FilterSpecification,
  GeoJSONSource,
  Map as MapLibreMap,
  MapGeoJSONFeature,
  Popup,
} from "maplibre-gl"
import { useEffect, useLayoutEffect, useRef } from "react"
import { CUSTOMER_COLOR, SOURCES, STATUSES, type SourceId, type StatusId } from "@/lib/sources"
import { type Basemap, getBasemap } from "@/lib/basemaps"
import type { Bounds, Waypoint } from "@/lib/types"


export type MapFilters = {
  source: SourceId
  statuses: StatusId[]
  showPlaces: boolean
  showCustomers: boolean
  colorByCoverage: boolean
  areaOnly: boolean
  region: string
}

export type MapSelection = {
  kind: "place" | "customer"
  id: string
  source?: SourceId
  lng?: number
  lat?: number
  name?: string
  fly?: number
}

export type SelectionShape = {
  point: [number, number]
  kind: "place" | "customer"
  match?: [number, number]
}

/** Where the map should frame; a new key re-frames even when the area is the same. */
export type MapFrame = { bounds: Bounds | "kenya"; key: number }

export type RouteShape = { line: [number, number][]; origin: [number, number] }

export const COVERAGE_COLORS = { found: CUSTOMER_COLOR, possible: "#8ab4f8", missing: "#7c3aed" }

const KENYA_CENTER: [number, number] = [37.6, 0.2]
const KENYA_BOUNDS: Bounds = [[33.9, -4.8], [41.95, 5.05]]
const PANEL_WIDTH = 408
const STATUS_COLOR: ExpressionSpecification = [
  "match", ["get", "st"],
  ...STATUSES.flatMap((s) => [s.code, s.color]),
  "#888888",
] as unknown as ExpressionSpecification

const placeLayer = (source: SourceId) => `places-${source}`
const placeLabelLayer = (source: SourceId) => `places-${source}-label`
const INTERACTIVE = ["customers", ...SOURCES.map((s) => placeLayer(s.id))]

function addDataLayers(map: MapLibreMap, tilesUrl: string, basemap: Basemap) {
  if (map.getSource("hasbah")) return
  // Our labels and halos follow the basemap's ground: light text on dark maps and imagery.
  const dark = basemap.tone === "dark"
  const halo = dark ? "#0b0f14" : "#ffffff"
  map.addSource("hasbah", { type: "vector", url: `pmtiles://${tilesUrl}` })

  for (const { id } of SOURCES) {
    map.addLayer({
      id: placeLayer(id),
      type: "circle",
      source: "hasbah",
      "source-layer": `places_${id}`,
      layout: { visibility: "none" },
      paint: {
        "circle-color": STATUS_COLOR,
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 1.2, 10, 2, 13, 2.8, 15, 4.5, 18, 8],
        "circle-opacity": ["interpolate", ["linear"], ["zoom"], 8, 0.6, 14, 0.9],
        "circle-stroke-color": halo,
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 12, 0, 15, 1],
      },
    })
  }

  map.addLayer({
    id: "customers",
    type: "circle",
    source: "hasbah",
    "source-layer": "customers",
    paint: {
      "circle-color": CUSTOMER_COLOR,
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 1.6, 10, 2.6, 13, 3.6, 15, 5.5, 18, 9],
      "circle-stroke-color": halo,
      "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 8, 0.3, 13, 1, 16, 1.6],
    },
  })

  const label = (id: string, sourceLayer: string, color: string) =>
    map.addLayer({
      id,
      type: "symbol",
      source: "hasbah",
      "source-layer": sourceLayer,
      minzoom: 15.5,
      layout: {
        "text-field": ["get", "n"],
        "text-font": basemap.font,
        "text-size": 11,
        "text-offset": [0, 1],
        "text-anchor": "top",
        "text-optional": true,
        "text-max-width": 9,
      },
      paint: { "text-color": color, "text-halo-color": halo, "text-halo-width": 1.4 },
    })
  for (const { id } of SOURCES) label(placeLabelLayer(id), `places_${id}`, dark ? "#e8eaed" : "#3c4043")
  label("customers-label", "customers", dark ? "#8ab4f8" : "#174ea6")
  map.setLayoutProperty("customers-label", "visibility", "visible")

  map.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: [] } })
  map.addLayer({
    id: "route-casing",
    type: "line",
    source: "route",
    filter: ["==", ["geometry-type"], "LineString"],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": dark ? "#174ea6" : "#ffffff", "line-width": ["interpolate", ["linear"], ["zoom"], 8, 5, 16, 11] },
  })
  map.addLayer({
    id: "route-line",
    type: "line",
    source: "route",
    filter: ["==", ["geometry-type"], "LineString"],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": dark ? "#8ab4f8" : "#1a73e8", "line-width": ["interpolate", ["linear"], ["zoom"], 8, 3, 16, 7] },
  })
  map.addLayer({
    id: "route-origin",
    type: "circle",
    source: "route",
    filter: ["==", ["geometry-type"], "Point"],
    paint: {
      "circle-radius": 7,
      "circle-color": dark ? "#202124" : "#ffffff",
      "circle-stroke-width": 3,
      "circle-stroke-color": dark ? "#e8eaed" : "#202124",
    },
  })

  map.addSource("selection", { type: "geojson", data: { type: "FeatureCollection", features: [] } })
  map.addLayer({
    id: "selection-line",
    type: "line",
    source: "selection",
    filter: ["==", ["geometry-type"], "LineString"],
    paint: { "line-color": dark ? "#e8eaed" : "#202124", "line-width": 2, "line-dasharray": [2, 1.5] },
  })
  map.addLayer({
    id: "selection-halo",
    type: "circle",
    source: "selection",
    filter: ["==", ["geometry-type"], "Point"],
    paint: {
      "circle-radius": ["case", ["==", ["get", "role"], "main"], 16, 11],
      "circle-color": ["case", ["==", ["get", "role"], "main"], "#ea4335", "#fbbc04"],
      "circle-opacity": 0.25,
      "circle-stroke-width": 2,
      "circle-stroke-color": ["case", ["==", ["get", "role"], "main"], "#ea4335", "#f29900"],
    },
  })
}

function syncFilters(map: MapLibreMap, filters: MapFilters) {
  if (!map.getSource("hasbah")) return
  const codes = STATUSES.filter((s) => filters.statuses.includes(s.id)).map((s) => s.code)
  const region = filters.region !== "all" ? filters.region : null
  const placeFilter: FilterSpecification = [
    "all",
    ["in", ["get", "st"], ["literal", codes]],
    ...(filters.areaOnly ? [["==", ["get", "a"], 1]] : []),
    ...(region ? [["==", ["get", "r"], region]] : []),
  ] as unknown as FilterSpecification
  const customerFilter: FilterSpecification = (
    region ? ["==", ["get", "r"], region] : ["has", "id"]
  ) as FilterSpecification

  for (const { id } of SOURCES) {
    const visible = filters.showPlaces && id === filters.source ? "visible" : "none"
    for (const layer of [placeLayer(id), placeLabelLayer(id)]) {
      map.setLayoutProperty(layer, "visibility", visible)
      map.setFilter(layer, placeFilter)
    }
  }

  const coverageKey = SOURCES.find((s) => s.id === filters.source)!.coverageKey
  for (const layer of ["customers", "customers-label"]) {
    map.setLayoutProperty(layer, "visibility", filters.showCustomers ? "visible" : "none")
    map.setFilter(layer, customerFilter)
  }
  map.setPaintProperty(
    "customers",
    "circle-color",
    filters.colorByCoverage
      ? ["match", ["get", coverageKey], 2, COVERAGE_COLORS.found, 1, COVERAGE_COLORS.possible, COVERAGE_COLORS.missing]
      : CUSTOMER_COLOR,
  )
}

function syncSelection(map: MapLibreMap, shape: SelectionShape | null) {
  const source = map.getSource("selection") as GeoJSONSource | undefined
  if (!source) return
  const features: GeoJSON.Feature[] = []
  if (shape) {
    if (shape.match) {
      features.push({
        type: "Feature",
        properties: {},
        geometry: { type: "LineString", coordinates: [shape.point, shape.match] },
      })
      features.push({ type: "Feature", properties: { role: "match" }, geometry: { type: "Point", coordinates: shape.match } })
    }
    features.push({ type: "Feature", properties: { role: "main" }, geometry: { type: "Point", coordinates: shape.point } })
  }
  source.setData({ type: "FeatureCollection", features })
}

function syncRoute(map: MapLibreMap, route: RouteShape | null) {
  const source = map.getSource("route") as GeoJSONSource | undefined
  if (!source) return
  const features: GeoJSON.Feature[] = route
    ? [
        { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: route.line } },
        { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: route.origin } },
      ]
    : []
  source.setData({ type: "FeatureCollection", features })
}

function popupContent(feature: MapGeoJSONFeature) {
  const root = document.createElement("div")
  root.className = "map-tip"
  const title = document.createElement("strong")
  title.textContent = String(feature.properties.n || "Unnamed")
  const meta = document.createElement("span")
  if (feature.layer.id === "customers") {
    meta.textContent = ["HASBAH customer", feature.properties.k].filter(Boolean).join(" · ")
  } else {
    const status = STATUSES.find((s) => s.code === feature.properties.st)
    meta.textContent = [feature.properties.c, status?.label].filter(Boolean).join(" · ")
  }
  root.append(title, meta)
  return root
}

type Props = {
  /** A basemap id from lib/basemaps. */
  basemap: string
  filters: MapFilters
  selection: MapSelection | null
  selectionShape: SelectionShape | null
  route: RouteShape | null
  /** While true, a click picks a directions start point instead of selecting. */
  picking: boolean
  panelOpen: boolean
  /** Changing this frames the map on an area: a region, or all of Kenya. */
  frame: MapFrame | null
  onSelect: (selection: MapSelection) => void
  onPick: (point: Waypoint) => void
}

export function MapView({
  basemap,
  filters,
  selection,
  selectionShape,
  route,
  picking,
  panelOpen,
  frame,
  onSelect,
  onPick,
}: Props) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapLibreMap | null>(null)
  const latest = useRef({ filters, selectionShape, route, basemap, picking, panelOpen, onSelect, onPick })
  useLayoutEffect(() => {
    latest.current = { filters, selectionShape, route, basemap, picking, panelOpen, onSelect, onPick }
  })

  useEffect(() => {
    let disposed = false
    let map: MapLibreMap | undefined
    let removeProtocol: (() => void) | undefined

    ;(async () => {
      const [maplibregl, { Protocol }] = await Promise.all([import("maplibre-gl"), import("pmtiles")])
      if (disposed || !container.current) return
      maplibregl.setWorkerUrl(new URL("/vendor/maplibre-gl-worker.mjs", window.location.href).href)
      const protocol = new Protocol({ metadata: true })
      maplibregl.addProtocol("pmtiles", protocol.tile)
      removeProtocol = () => maplibregl.removeProtocol("pmtiles")

      const tilesUrl = new URL(process.env.NEXT_PUBLIC_TILES_URL ?? "/tiles/hasbah.pmtiles", window.location.href).href
      const m = new maplibregl.Map({
        container: container.current,
        style: getBasemap(latest.current.basemap).style,
        center: KENYA_CENTER,
        zoom: 6,
        minZoom: 4,
        maxZoom: 19,
        hash: "map",
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
      })
      map = m
      mapRef.current = m
      m.touchZoomRotate.disableRotation()
      m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right")
      m.addControl(
        new maplibregl.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: false }),
        "bottom-right",
      )
      m.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left")

      const hoverPopup: Popup = new maplibregl.Popup({
        closeButton: false,
        closeOnClick: false,
        offset: 10,
        className: "map-popup",
      })

      m.on("style.load", () => {
        addDataLayers(m, tilesUrl, getBasemap(latest.current.basemap))
        syncFilters(m, latest.current.filters)
        syncSelection(m, latest.current.selectionShape)
        syncRoute(m, latest.current.route)
      })

      const hit = (point: { x: number; y: number }) => {
        const layers = INTERACTIVE.filter((id) => m.getLayer(id))
        if (!layers.length) return undefined
        const pad = 5
        const features = m.queryRenderedFeatures(
          [
            [point.x - pad, point.y - pad],
            [point.x + pad, point.y + pad],
          ],
          { layers },
        )
        return features.find((f) => f.layer.id === "customers") ?? features[0]
      }

      m.on("mousemove", (event) => {
        const feature = hit(event.point)
        m.getCanvas().style.cursor = feature ? "pointer" : ""
        if (feature && feature.geometry.type === "Point") {
          hoverPopup
            .setLngLat(feature.geometry.coordinates as [number, number])
            .setDOMContent(popupContent(feature))
            .addTo(m)
        } else {
          hoverPopup.remove()
        }
      })
      m.on("mouseout", () => hoverPopup.remove())

      m.on("click", (event) => {
        const feature = hit(event.point)
        if (latest.current.picking) {
          if (feature?.geometry.type === "Point") {
            const [lng, lat] = feature.geometry.coordinates as [number, number]
            latest.current.onPick({ name: String(feature.properties.n || "Selected point"), lng, lat })
          } else {
            latest.current.onPick({ name: "Dropped pin", lng: event.lngLat.lng, lat: event.lngLat.lat })
          }
          return
        }
        if (!feature || feature.geometry.type !== "Point") return
        const [lng, lat] = feature.geometry.coordinates as [number, number]
        const isCustomer = feature.layer.id === "customers"
        latest.current.onSelect({
          kind: isCustomer ? "customer" : "place",
          id: String(feature.properties.id),
          source: isCustomer ? undefined : (feature.layer.id.replace("places-", "") as SourceId),
          name: feature.properties.n ? String(feature.properties.n) : undefined,
          lng,
          lat,
        })
      })
    })()

    return () => {
      disposed = true
      map?.remove()
      mapRef.current = null
      removeProtocol?.()
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.setStyle(getBasemap(basemap).style, { diff: false })
  }, [basemap])

  useEffect(() => {
    if (mapRef.current) syncFilters(mapRef.current, filters)
  }, [filters])

  useEffect(() => {
    if (mapRef.current) syncSelection(mapRef.current, selectionShape)
  }, [selectionShape])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    syncRoute(map, route)
    if (!route || route.line.length < 2) return
    let bounds: [[number, number], [number, number]] = [[Infinity, Infinity], [-Infinity, -Infinity]]
    for (const [x, y] of route.line) {
      bounds = [[Math.min(bounds[0][0], x), Math.min(bounds[0][1], y)], [Math.max(bounds[1][0], x), Math.max(bounds[1][1], y)]]
    }
    map.fitBounds(bounds, { padding: framePadding(latest.current.panelOpen, 80), maxZoom: 17, duration: 900 })
  }, [route])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !selection?.fly || selection.lng === undefined || selection.lat === undefined) return
    map.flyTo({
      center: [selection.lng, selection.lat],
      zoom: Math.max(map.getZoom(), 16),
      speed: 1.6,
      padding: framePadding(latest.current.panelOpen, 0),
    })
  }, [selection?.fly, selection?.lng, selection?.lat])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !frame) return
    map.fitBounds(frame.bounds === "kenya" ? KENYA_BOUNDS : frame.bounds, {
      padding: framePadding(latest.current.panelOpen, 24),
      maxZoom: 13,
      duration: 1000,
    })
  }, [frame])

  // MapLibre sets position: relative on its container, so the sizing lives on a wrapper.
  return (
    <div className="absolute inset-0">
      <div ref={container} className="h-full w-full" aria-label="Map of customers and places" role="region" />
    </div>
  )
}

// Keeps framed content clear of the side panel on wide screens.
function framePadding(panelOpen: boolean, base: number) {
  const left = panelOpen && window.innerWidth > 760 ? PANEL_WIDTH + base : base
  // Extra room on the right for the zoom buttons, and at the top for the chips.
  return { top: base + 56, right: base ? base + 40 : 0, bottom: base, left }
}
