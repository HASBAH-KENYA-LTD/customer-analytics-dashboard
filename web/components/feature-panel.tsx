"use client"

import { cn } from "cn"
import {
  BadgeCheck,
  Building2,
  CalendarClock,
  CalendarPlus,
  Check,
  Copy,
  Crosshair,
  Gauge,
  Hash,
  type LucideIcon,
  Map as MapIcon,
  MapPin,
  Navigation,
  Phone,
  Route,
  ShieldCheck,
  Store,
  Tag,
  UserRound,
  Users,
} from "lucide-react"
import { useEffect, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Item, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { cleanPhone, formatDate, formatDistance, formatKES, formatNumber, titleCase } from "@/lib/format"
import { SOURCES, STATUSES, sourceLabel } from "@/lib/sources"
import type { CustomerDetail, FeatureDetail, PlaceDetail, Waypoint } from "@/lib/types"
import { COVERAGE_COLORS, type MapSelection } from "./map-view"

type Props = {
  detail: FeatureDetail | null
  loading: boolean
  error: string | null
  onSelect: (selection: MapSelection) => void
  onDirections: (to: Waypoint) => void
}

export function FeaturePanel({ detail, loading, error, onSelect, onDirections }: Props) {
  if (error) return <p className="px-5 py-4 text-sm text-destructive">{error}</p>
  if (!detail) return loading ? <PanelSkeleton /> : null

  const name = detail.name || "Unnamed place"
  const zoom = () =>
    onSelect(
      detail.kind === "place"
        ? { kind: "place", id: detail.id, source: detail.source, name, lng: detail.lng, lat: detail.lat, fly: Date.now() }
        : { kind: "customer", id: detail.id, name, lng: detail.lng, lat: detail.lat, fly: Date.now() },
    )

  return (
    <article className="flex flex-col pb-4" aria-busy={loading}>
      <header className="flex flex-col gap-1 px-5 pt-1 pb-4">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          {detail.kind === "customer" ? "HASBAH customer" : `${sourceLabel(detail.source)} place`}
        </p>
        <h1 className="text-[1.375rem] leading-7 font-normal text-balance">{name}</h1>
        <p className="text-sm text-muted-foreground">
          {detail.kind === "customer"
            ? [detail.code, titleCase(detail.category), titleCase(detail.channel)].filter(Boolean).join(" · ")
            : titleCase(detail.category) || "Uncategorised"}
        </p>
        {detail.kind === "place" ? <StatusBadge status={detail.status} /> : null}
      </header>

      <div className="flex justify-evenly px-5 pb-4">
        <ActionButton icon={Navigation} label="Directions" primary onClick={() => onDirections({ name, lng: detail.lng, lat: detail.lat })} />
        <ActionButton icon={Crosshair} label="Zoom to" onClick={zoom} />
        <CopyButton text={`${detail.lat.toFixed(6)}, ${detail.lng.toFixed(6)}`} />
      </div>

      <Separator />
      {detail.kind === "place" ? <PlaceBody place={detail} onSelect={onSelect} /> : <CustomerBody customer={detail} onSelect={onSelect} />}
    </article>
  )
}

function PlaceBody({ place, onSelect }: { place: PlaceDetail; onSelect: Props["onSelect"] }) {
  return (
    <>
      <section className="flex flex-col gap-2 px-5 py-4">
        {place.customer ? (
          <>
            <h2 className="text-sm font-semibold">
              {place.status === "matched" ? "Matched HASBAH customer" : "Closest similar customer"}
            </h2>
            <Item
              variant="outline"
              size="sm"
              render={
                <button
                  type="button"
                  onClick={() =>
                    onSelect({
                      kind: "customer",
                      id: place.customer!.id,
                      name: place.customer!.name,
                      lng: place.customer!.lng,
                      lat: place.customer!.lat,
                      fly: Date.now(),
                    })
                  }
                />
              }
              className="text-left hover:bg-muted"
            >
              <ItemMedia>
                <span className="grid size-9 place-items-center rounded-full bg-muted text-route" aria-hidden="true">
                  <Store className="size-4" />
                </span>
              </ItemMedia>
              <ItemContent className="min-w-0">
                <ItemTitle className="w-full truncate">{place.customer.name}</ItemTitle>
                <ItemDescription className="truncate">
                  {[place.customer.code, titleCase(place.customer.region), titleCase(place.customer.route)]
                    .filter(Boolean)
                    .join(" · ")}
                </ItemDescription>
              </ItemContent>
            </Item>
            <p className="text-xs text-muted-foreground">
              {formatDistance(place.distance_m)} apart
              {place.name_sim === null ? "" : ` · names ${Math.round(place.name_sim * 100)}% similar`}
            </p>
          </>
        ) : (
          <>
            <h2 className="text-sm font-semibold">Not a HASBAH customer yet</h2>
            <p className="text-sm text-muted-foreground">
              The nearest customer is {formatDistance(place.nearest_m)} away
              {place.area_region ? `, in ${titleCase(place.area_region)}` : ""}.
              {place.in_area ? " It's inside an area HASBAH already serves." : " It's outside current HASBAH coverage."}
            </p>
          </>
        )}
      </section>
      <Separator />
      <InfoList
        rows={[
          [MapPin, "Address", place.address],
          [Building2, "Locality", place.locality ?? place.region],
          [Phone, "Phone", cleanPhone(place.phone)],
          [Tag, "Category path", place.category_detail],
          [Gauge, "Source confidence", place.confidence === null ? null : `${Math.round(place.confidence * 100)}%`],
          [Hash, `${sourceLabel(place.source)} ID`, place.source_id],
        ]}
      />
    </>
  )
}

function CustomerBody({ customer, onSelect }: { customer: CustomerDetail; onSelect: Props["onSelect"] }) {
  const metrics = [
    ["Total value", customer.total_value === null ? null : formatKES(customer.total_value)],
    ["Visits", customer.total_visits === null ? null : formatNumber(customer.total_visits)],
    ["Last sale", customer.last_sale_at ? formatDate(customer.last_sale_at) : null],
  ].filter((m): m is [string, string] => m[1] !== null)

  return (
    <>
      {metrics.length ? (
        <>
          <dl className="grid grid-cols-3 gap-3 px-5 py-4">
            {metrics.map(([label, value]) => (
              <div key={label} className="flex min-w-0 flex-col gap-0.5">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="truncate text-base font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <Separator />
        </>
      ) : null}

      <section className="flex flex-col py-3" aria-labelledby="sources-heading">
        <h2 id="sources-heading" className="px-5 pb-1 text-sm font-semibold">
          Listed in place data
        </h2>
        {SOURCES.map((source) => {
          const hit = customer.coverage.find((c) => c.source === source.id)
          const color = !hit ? COVERAGE_COLORS.missing : hit.status === "matched" ? COVERAGE_COLORS.found : COVERAGE_COLORS.possible
          const body = (
            <>
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden="true" />
              <span className="w-28 shrink-0 text-sm font-medium">{source.label}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                {hit ? (
                  <>
                    <span className="truncate text-sm">{hit.name || "Unnamed"}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {hit.status === "matched" ? "Match" : "Possible match"} · {formatDistance(hit.distance_m)}
                      {hit.name_sim !== null ? ` · ${Math.round(hit.name_sim * 100)}% name` : ""}
                    </span>
                  </>
                ) : (
                  <span className="text-sm text-muted-foreground">Not listed</span>
                )}
              </span>
            </>
          )
          return hit ? (
            <button
              key={source.id}
              type="button"
              className="flex items-center gap-3 px-5 py-2 text-left outline-none hover:bg-muted/60 focus-visible:bg-muted"
              onClick={() =>
                onSelect({ kind: "place", id: hit.id, source: source.id, name: hit.name ?? undefined, lng: hit.lng, lat: hit.lat, fly: Date.now() })
              }
            >
              {body}
            </button>
          ) : (
            <div key={source.id} className="flex items-center gap-3 px-5 py-2">
              {body}
            </div>
          )
        })}
      </section>

      <Separator />
      <InfoList
        rows={[
          [MapPin, "Address", customer.address],
          [MapIcon, "Region · Territory", [titleCase(customer.region), titleCase(customer.territory)].filter(Boolean).join(" · ")],
          [Route, "Route", titleCase(customer.route)],
          [Building2, "Location", titleCase(customer.location_name)],
          [Tag, "Sub category", titleCase(customer.sub_category)],
          [Phone, "Phone", cleanPhone(customer.phone)],
          [UserRound, "Serviced by", customer.serviced_by],
          [Users, "Rep category", customer.rep_category],
          [BadgeCheck, "Status", customer.status],
          [ShieldCheck, "Verification", customer.verification],
          [CalendarClock, "Last visit", customer.last_visit_at ? formatDate(customer.last_visit_at) : null],
          [CalendarPlus, "Customer since", customer.created_at ? formatDate(customer.created_at) : null],
        ]}
      />
    </>
  )
}

function StatusBadge({ status }: { status: PlaceDetail["status"] }) {
  const s = STATUSES.find((x) => x.id === status)!
  return (
    <Badge variant="outline" className="mt-1.5 gap-1.5">
      <span className="size-2 rounded-full" style={{ background: s.color }} aria-hidden="true" />
      {s.label}
    </Badge>
  )
}

function ActionButton({
  icon: Icon,
  label,
  primary,
  onClick,
}: {
  icon: LucideIcon
  label: string
  primary?: boolean
  onClick: () => void
}) {
  return (
    <button type="button" onClick={onClick} className="group flex w-20 flex-col items-center gap-1.5 outline-none">
      <span
        className={cn(
          "grid size-10 place-items-center rounded-full transition-colors group-focus-visible:ring-3 group-focus-visible:ring-ring/40",
          primary
            ? "bg-primary text-primary-foreground group-hover:bg-primary/85"
            : "border bg-background text-primary group-hover:bg-muted",
        )}
      >
        <Icon className="size-[1.125rem]" aria-hidden="true" />
      </span>
      <span className="text-xs font-medium text-primary">{label}</span>
    </button>
  )
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(timer)
  }, [copied])
  return (
    <ActionButton
      icon={copied ? Check : Copy}
      label={copied ? "Copied" : "Coordinates"}
      onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true))}
    />
  )
}

function InfoList({ rows }: { rows: [LucideIcon, string, string | null | undefined][] }) {
  const shown = rows.filter(([, , value]) => value)
  if (!shown.length) return null
  return (
    <dl className="flex flex-col py-2">
      {shown.map(([Icon, label, value]) => (
        <div key={label} className="flex gap-4 px-5 py-2.5">
          <Icon className="mt-0.5 size-[1.125rem] shrink-0 text-primary" aria-hidden="true" />
          {/* The label comes first for screen readers and shows under the value. */}
          <div className="flex min-w-0 flex-col-reverse">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-sm [overflow-wrap:anywhere]">{value}</dd>
          </div>
        </div>
      ))}
    </dl>
  )
}

function PanelSkeleton() {
  return (
    <div className="flex flex-col gap-3 px-5 pt-2" aria-hidden="true">
      <Skeleton className="h-3 w-24" />
      <Skeleton className="h-7 w-3/4" />
      <Skeleton className="h-4 w-1/2" />
      <div className="flex justify-evenly py-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="size-10 rounded-full" />
        ))}
      </div>
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  )
}

