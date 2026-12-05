"use client"

import { cn } from "cn"
import {
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  ArrowUpLeft,
  ArrowUpRight,
  Bike,
  Car,
  CornerUpLeft,
  CornerUpRight,
  Footprints,
  LocateFixed,
  type LucideIcon,
  MapPin,
  Merge,
  MousePointerClick,
  Navigation2,
  RotateCw,
  Split,
  Undo2,
  X,
} from "lucide-react"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { formatDistance, formatDuration } from "@/lib/format"
import type { SourceId } from "@/lib/sources"
import type { RouteProfile, RouteResult, RouteStep, Waypoint } from "@/lib/types"
import { SearchBox } from "./search-box"

export type DirectionsState = { to: Waypoint; from: Waypoint | null; profile: RouteProfile }

const PROFILES: { value: RouteProfile; label: string; icon: LucideIcon }[] = [
  { value: "car", label: "Drive", icon: Car },
  { value: "foot", label: "Walk", icon: Footprints },
  { value: "bike", label: "Cycle", icon: Bike },
]

type Props = {
  state: DirectionsState
  onChange: (update: Partial<DirectionsState>) => void
  onBack: () => void
  route: RouteResult | null
  loading: boolean
  error: string | null
  picking: boolean
  setPicking: (picking: boolean) => void
  source: SourceId
}

export function DirectionsPanel({ state, onChange, onBack, route, loading, error, picking, setPicking, source }: Props) {
  const [locating, setLocating] = useState(false)
  const [locateError, setLocateError] = useState<string | null>(null)

  const locate = () => {
    if (!navigator.geolocation) {
      setLocateError("This browser can't share your location.")
      return
    }
    setLocating(true)
    setLocateError(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocating(false)
        setPicking(false)
        onChange({ from: { name: "Your location", lng: position.coords.longitude, lat: position.coords.latitude } })
      },
      (failure) => {
        setLocating(false)
        setLocateError(
          failure.code === failure.PERMISSION_DENIED
            ? "Location access is blocked. Allow it in the browser, or choose a start point."
            : "Couldn't find your location. Choose a start point instead.",
        )
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    )
  }

  return (
    <section className="flex flex-col pb-4" aria-label="Directions">
      <div className="flex items-center gap-2 px-3 pb-3">
        <Button variant="ghost" size="icon-lg" aria-label="Back to details" onClick={onBack}>
          <ArrowLeft />
        </Button>
        <ToggleGroup
          aria-label="Travel mode"
          deselectable={false}
          value={[state.profile]}
          onValueChange={(value) => value[0] && onChange({ profile: value[0] as RouteProfile })}
          className="flex-1 justify-center"
        >
          {PROFILES.map(({ value, label, icon: Icon }) => (
            <ToggleGroupItem key={value} value={value} className="gap-1.5 rounded-full px-3 aria-pressed:bg-primary/12 aria-pressed:text-primary">
              <Icon data-icon="inline-start" />
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <div className="flex gap-3 px-5">
        <div className="flex flex-col items-center py-3.5" aria-hidden="true">
          <span className="size-3 rounded-full border-2 border-foreground/70" />
          <span className="my-1 w-px flex-1 border-l-2 border-dotted border-muted-foreground/50" />
          <MapPin className="size-4 text-brand-red" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          {state.from ? (
            <WaypointField label="Start" name={state.from.name} onClear={() => onChange({ from: null })} />
          ) : (
            <SearchBox
              variant="field"
              source={source}
              placeholder="Choose a starting point"
              autoFocus
              onSelect={(s) => {
                if (s.lng === undefined || s.lat === undefined) return
                setPicking(false)
                onChange({ from: { name: s.name ?? "Start", lng: s.lng, lat: s.lat } })
              }}
            />
          )}
          <WaypointField label="Destination" name={state.to.name} />
        </div>
        <Button
          variant="ghost"
          size="icon-lg"
          className="self-center"
          aria-label="Swap start and destination"
          disabled={!state.from}
          onClick={() => state.from && onChange({ from: state.to, to: state.from })}
        >
          <ArrowUpDown />
        </Button>
      </div>

      {!state.from ? (
        <div className="flex flex-col px-3 pt-3">
          <OptionRow icon={LocateFixed} label="Your location" busy={locating} onClick={locate} />
          <OptionRow
            icon={MousePointerClick}
            label={picking ? "Click a spot on the map…" : "Choose on map"}
            active={picking}
            onClick={() => setPicking(!picking)}
          />
          {locateError ? <p className="px-3 pt-1 text-xs text-destructive">{locateError}</p> : null}
        </div>
      ) : null}

      <Separator className="mt-4" />

      {state.from ? (
        loading ? (
          <p className="flex items-center gap-2 px-5 py-5 text-sm text-muted-foreground">
            <Spinner /> Finding a route…
          </p>
        ) : error ? (
          <p className="px-5 py-5 text-sm text-destructive">{error}</p>
        ) : route ? (
          <RouteDetails route={route} />
        ) : null
      ) : (
        <p className="px-5 py-5 text-sm text-muted-foreground">
          Choose where you&apos;re starting from to see the route on the map.
        </p>
      )}
    </section>
  )
}

function WaypointField({ label, name, onClear }: { label: string; name: string; onClear?: () => void }) {
  return (
    <div className="flex h-10 items-center gap-2 rounded-xl border px-3">
      <span className="sr-only">{label}:</span>
      <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
      {onClear ? (
        <Button variant="ghost" size="icon-xs" aria-label={`Change ${label.toLowerCase()}`} onClick={onClear} className="-mr-1">
          <X />
        </Button>
      ) : null}
    </div>
  )
}

function OptionRow({
  icon: Icon,
  label,
  onClick,
  busy,
  active,
}: {
  icon: LucideIcon
  label: string
  onClick: () => void
  busy?: boolean
  active?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-pressed={active}
      className={cn(
        "flex items-center gap-4 rounded-xl px-3 py-2.5 text-left text-sm outline-none hover:bg-muted focus-visible:bg-muted disabled:opacity-60",
        active && "bg-primary/10 text-primary hover:bg-primary/15",
      )}
    >
      <span className="grid size-8 place-items-center rounded-full bg-muted text-primary" aria-hidden="true">
        {busy ? <Spinner /> : <Icon className="size-4" />}
      </span>
      {label}
    </button>
  )
}

function RouteDetails({ route }: { route: RouteResult }) {
  return (
    <>
      <div className="flex flex-col gap-0.5 px-5 py-4">
        <p className="text-2xl font-semibold tabular-nums">
          {formatDuration(route.duration)}{" "}
          <span className="text-base font-normal text-muted-foreground">({formatDistance(route.distance)})</span>
        </p>
        {route.summary ? <p className="text-sm text-muted-foreground">via {route.summary}</p> : null}
      </div>
      <Separator />
      <ol className="flex flex-col py-2" aria-label="Turn-by-turn directions">
        {route.steps.map((step, i) => {
          const Icon = maneuverIcon(step)
          const last = i === route.steps.length - 1
          return (
            <li key={i} className="flex gap-4 px-5 py-2.5">
              <Icon className={cn("mt-0.5 size-5 shrink-0", last ? "text-brand-red" : "text-muted-foreground")} aria-hidden="true" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5 border-b pb-2.5">
                <span className="text-sm">{step.instruction}</span>
                {step.distance > 0 && !last ? (
                  <span className="text-xs text-muted-foreground tabular-nums">{formatDistance(step.distance)}</span>
                ) : null}
              </div>
            </li>
          )
        })}
      </ol>
      <p className="px-5 pt-2 text-xs text-muted-foreground">
        Routes from OpenStreetMap. Times don&apos;t include traffic, so allow extra time.
      </p>
    </>
  )
}

function maneuverIcon(step: RouteStep): LucideIcon {
  if (step.type === "depart") return Navigation2
  if (step.type === "arrive") return MapPin
  if (step.type.includes("roundabout") || step.type.includes("rotary")) return RotateCw
  if (step.type === "merge") return Merge
  if (step.type === "fork") return Split
  switch (step.modifier) {
    case "uturn":
      return Undo2
    case "left":
    case "sharp left":
      return CornerUpLeft
    case "right":
    case "sharp right":
      return CornerUpRight
    case "slight left":
      return ArrowUpLeft
    case "slight right":
      return ArrowUpRight
    default:
      return ArrowUp
  }
}
