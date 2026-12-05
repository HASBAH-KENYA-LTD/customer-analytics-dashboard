"use client"

import { useShortcut } from "@ui-sdk/react/shortcuts"
import { ChevronLeft } from "lucide-react"
import { useCallback, useMemo, useState, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import type { FeatureDetail, RegionBounds, RouteResult, Waypoint } from "@/lib/types"
import { setBasemapChoice, useBasemapChoice } from "@/lib/basemap-store"
import type { Basemap } from "@/lib/basemaps"
import { useJson } from "@/lib/use-json"
import { BasemapPicker } from "./basemap-picker"
import { DirectionsPanel, type DirectionsState } from "./directions-panel"
import { FeaturePanel } from "./feature-panel"
import { MapControls } from "./map-controls"
import {
  type MapFilters,
  type MapFrame,
  type MapSelection,
  MapView,
  type RouteShape,
  type SelectionShape,
} from "./map-view"
import { OverviewPanel } from "./overview-panel"
import { SearchBox } from "./search-box"

const DEFAULT_FILTERS: MapFilters = {
  source: "overture",
  statuses: ["matched", "possible", "prospect"],
  showPlaces: true,
  showCustomers: true,
  colorByCoverage: false,
  areaOnly: false,
  region: "all",
}

function subscribeTheme(onChange: () => void) {
  const observer = new MutationObserver(onChange)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] })
  return () => observer.disconnect()
}

const readTheme = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light")

function setTheme(theme: "light" | "dark") {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem("theme", theme)
  } catch {}
}

export function MapApp() {
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "light" as const)
  const [filters, setFilterState] = useState(DEFAULT_FILTERS)
  const basemaps = useBasemapChoice()
  const [selection, setSelection] = useState<MapSelection | null>(null)
  const [directions, setDirections] = useState<DirectionsState | null>(null)
  const [picking, setPicking] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [frame, setFrame] = useState<MapFrame | null>(null)
  const regions = useJson<{ regions: RegionBounds[] }>("/api/regions")

  const frameRegion = useCallback(
    (region: string) => {
      const match = regions.data?.regions.find((r) => r.region === region)
      setFrame({ bounds: region === "all" || !match ? "kenya" : match.bounds, key: Date.now() })
    },
    [regions.data],
  )

  const setFilters = useCallback(
    (update: Partial<MapFilters>) => {
      // Picking a region also moves the map there, like choosing a place does.
      if (update.region !== undefined && update.region !== filters.region) frameRegion(update.region)
      setFilterState((f) => ({ ...f, ...update }))
    },
    [filters.region, frameRegion],
  )

  const select = useCallback((next: MapSelection) => {
    if (next.source) setFilterState((f) => (f.source === next.source ? f : { ...f, source: next.source! }))
    setSelection(next)
    setDirections(null)
    setPicking(false)
    setCollapsed(false)
  }, [])

  const closeAll = useCallback(() => {
    setSelection(null)
    setDirections(null)
    setPicking(false)
  }, [])

  const closeDirections = () => {
    setDirections(null)
    setPicking(false)
  }

  useShortcut(
    "escape",
    () => {
      if (picking) setPicking(false)
      else if (directions) closeDirections()
      else setSelection(null)
    },
    { when: () => selection !== null || directions !== null, description: "Close" },
  )

  const detail = useJson<FeatureDetail>(
    selection ? `/api/feature?kind=${selection.kind}&id=${encodeURIComponent(selection.id)}` : null,
  )
  const current = detail.data && detail.data.id === selection?.id ? detail.data : null

  const routeUrl =
    directions?.from &&
    `/api/route?profile=${directions.profile}&from=${directions.from.lng},${directions.from.lat}&to=${directions.to.lng},${directions.to.lat}`
  const route = useJson<RouteResult>(routeUrl || null)
  const routeReady = Boolean(routeUrl) && !route.loading && !route.error ? route.data : null

  const routeShape = useMemo<RouteShape | null>(
    () => (routeReady && directions?.from ? { line: routeReady.geometry, origin: [directions.from.lng, directions.from.lat] } : null),
    // Rebuild only when a new route arrives, so the map doesn't refit on unrelated renders.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [routeReady],
  )

  const shape = useMemo<SelectionShape | null>(() => {
    if (!selection) return null
    if (current?.kind === "place") {
      return {
        kind: "place",
        point: [current.lng, current.lat],
        match: current.customer && !directions ? [current.customer.lng, current.customer.lat] : undefined,
      }
    }
    if (current?.kind === "customer") {
      const hit = directions ? undefined : current.coverage.find((c) => c.source === filters.source)
      return { kind: "customer", point: [current.lng, current.lat], match: hit ? [hit.lng, hit.lat] : undefined }
    }
    if (selection.lng !== undefined && selection.lat !== undefined) {
      return { kind: selection.kind, point: [selection.lng, selection.lat] }
    }
    return null
  }, [selection, current, filters.source, directions])

  const openDirections = (to: Waypoint) => setDirections({ to, from: null, profile: "car" })

  return (
    <main className="app-shell" data-collapsed={collapsed ? "" : undefined} data-picking={picking ? "" : undefined}>
      <MapView
        basemap={basemaps[theme]}
        filters={filters}
        selection={selection}
        selectionShape={shape}
        route={routeShape}
        picking={picking}
        panelOpen={!collapsed}
        frame={frame}
        onSelect={select}
        onPick={(from) => {
          setPicking(false)
          setDirections((d) => (d ? { ...d, from } : d))
        }}
      />

      <aside className="side-panel" aria-label="Customers and places">
        <div className="h-[4.5rem] shrink-0 max-[760px]:hidden" />
        <button
          type="button"
          className="mx-auto mt-2 mb-1 hidden h-1.5 w-10 shrink-0 rounded-full bg-muted-foreground/30 max-[760px]:block"
          aria-label={collapsed ? "Expand panel" : "Collapse panel"}
          onClick={() => setCollapsed((c) => !c)}
        />
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pt-2 [scrollbar-width:thin]">
          <div hidden={selection !== null || directions !== null}>
            <OverviewPanel filters={filters} setFilters={setFilters} />
          </div>
          {directions ? (
            <DirectionsPanel
              state={directions}
              onChange={(update) => setDirections((d) => (d ? { ...d, ...update } : d))}
              onBack={closeDirections}
              route={routeReady}
              loading={route.loading}
              error={route.error}
              picking={picking}
              setPicking={setPicking}
              source={filters.source}
            />
          ) : selection ? (
            <FeaturePanel
              detail={current}
              loading={detail.loading}
              error={detail.error}
              onSelect={select}
              onDirections={openDirections}
            />
          ) : null}
        </div>
      </aside>

      <div className="search-dock">
        <SearchBox
          source={filters.source}
          onSelect={select}
          selectedName={current?.name ?? selection?.name ?? (selection ? "" : null)}
          active={selection !== null || directions !== null}
          onClear={closeAll}
          onHome={() => {
            closeAll()
            setFrame({ bounds: "kenya", key: Date.now() })
          }}
        />
      </div>

      <Tooltip>
        <TooltipTrigger
          render={<Button variant="outline" />}
          className="panel-tab h-12 w-6 rounded-l-none rounded-r-lg border-l-0 bg-background p-0 shadow-float dark:bg-background"
          aria-label={collapsed ? "Show side panel" : "Hide side panel"}
          aria-expanded={!collapsed}
          onClick={() => setCollapsed((c) => !c)}
        >
          <ChevronLeft className="transition-transform" />
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={6}>
          {collapsed ? "Show side panel" : "Hide side panel"}
        </TooltipContent>
      </Tooltip>

      <div className="map-basemap">
        <BasemapPicker
          theme={theme}
          choice={basemaps}
          onPick={(picked: Basemap) => {
            // A light or dark map also switches the app to that theme; imagery suits both.
            if (picked.group === "imagery") {
              setBasemapChoice({ [theme]: picked.id })
            } else {
              setBasemapChoice({ [picked.group]: picked.id })
              if (picked.group !== theme) setTheme(picked.group)
            }
          }}
        />
      </div>

      <MapControls
        filters={filters}
        setFilters={setFilters}
        theme={theme}
        onToggleTheme={() => setTheme(theme === "dark" ? "light" : "dark")}
      />
    </main>
  )
}
