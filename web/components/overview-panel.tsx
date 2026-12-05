"use client"

import { cn } from "cn"
import { Download } from "lucide-react"
import type { ReactNode } from "react"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { formatDate, formatNumber, formatPercent, titleCase } from "@/lib/format"
import { CUSTOMER_COLOR, SOURCES, STATUSES, type StatusId } from "@/lib/sources"
import type { Stats } from "@/lib/types"
import { useJson } from "@/lib/use-json"
import { COVERAGE_COLORS, type MapFilters } from "./map-view"

type Props = {
  filters: MapFilters
  setFilters: (update: Partial<MapFilters>) => void
}

const STATUS_HINTS: Record<StatusId, string> = {
  matched: "Places matched to a HASBAH customer",
  possible: "Similar name close to a customer",
  prospect: "Not HASBAH customers yet",
}

export function OverviewPanel({ filters, setFilters }: Props) {
  const scope = `region=${filters.region}&area=${filters.areaOnly ? 1 : 0}`
  const stats = useJson<Stats>(`/api/stats?${scope}`)
  const categories = useJson<{ categories: { category: string; n: number }[] }>(
    `/api/categories?source=${filters.source}&${scope}`,
  )
  const meta = useJson<{ loaded_at: string; customers: number; places: number } | null>("/api/meta")

  const current = stats.data?.sources.find((s) => s.source === filters.source)
  const customers = stats.data?.customers ?? 0
  const sourceLabel = SOURCES.find((s) => s.id === filters.source)!.label
  const maxCategory = Math.max(1, ...(categories.data?.categories.map((c) => c.n) ?? [1]))
  const scoped = [filters.region !== "all" ? titleCase(filters.region) : null, filters.areaOnly ? "near customers" : null]
    .filter(Boolean)
    .join(" · ")

  const toggleStatus = (id: StatusId, on: boolean) =>
    setFilters({ statuses: on ? [...filters.statuses, id] : filters.statuses.filter((s) => s !== id) })

  return (
    <div className="flex flex-col pb-4">
      <section className="flex flex-col gap-3 px-5 pt-1 pb-5" aria-busy={stats.loading}>
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">
            HASBAH customers listed in {sourceLabel}
            {scoped ? <span className="text-foreground/70"> · {scoped}</span> : null}
          </p>
          {stats.error ? (
            <p className="text-sm text-destructive">Couldn&apos;t load figures: {stats.error}</p>
          ) : current ? (
            <p className="flex items-baseline gap-2">
              <span className="text-4xl font-semibold tracking-tight tabular-nums">
                {formatPercent(current.customersMatched, customers)}
              </span>
              <span className="text-sm text-muted-foreground tabular-nums">
                {formatNumber(current.customersMatched)} of {formatNumber(customers)}
              </span>
            </p>
          ) : (
            <Skeleton className="h-10 w-40" />
          )}
        </div>
        <Progress value={current ? (current.customersMatched / Math.max(customers, 1)) * 100 : 0} aria-label="Share of customers found" />
        <p className="text-xs text-muted-foreground">
          {current ? `Plus ${formatNumber(current.customersPossible)} possible matches. ` : ""}
          Matched by name within 100 m.
        </p>
      </section>

      <Separator />

      <section className="flex flex-col py-3" aria-labelledby="layers-heading">
        <SectionHeading id="layers-heading">On the map</SectionHeading>
        <LayerRow
          swatch={
            filters.colorByCoverage ? (
              <span className="flex -space-x-1" aria-hidden="true">
                {[COVERAGE_COLORS.found, COVERAGE_COLORS.possible, COVERAGE_COLORS.missing].map((c) => (
                  <Dot key={c} color={c} ring />
                ))}
              </span>
            ) : (
              <Dot color={CUSTOMER_COLOR} ring />
            )
          }
          label="HASBAH customers"
          hint={
            filters.colorByCoverage
              ? `Blue if in ${sourceLabel}, light blue if possible, purple if missing`
              : "Your current customers"
          }
          count={stats.data?.customers}
          checked={filters.showCustomers}
          onChange={(showCustomers) => setFilters({ showCustomers })}
        />
        {STATUSES.map((s) => (
          <LayerRow
            key={s.id}
            swatch={<Dot color={s.color} />}
            label={s.id === "matched" ? "Already customers" : s.id === "possible" ? "Possible matches" : "Prospects"}
            hint={STATUS_HINTS[s.id]}
            count={current?.[s.id]}
            checked={filters.statuses.includes(s.id)}
            onChange={(on) => toggleStatus(s.id, on)}
          />
        ))}
      </section>

      <Separator />

      <section className="flex flex-col gap-1 py-3" aria-labelledby="compare-heading">
        <SectionHeading id="compare-heading">Compare sources</SectionHeading>
        <table className="mx-5 text-sm tabular-nums">
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th scope="col" className="py-1.5 text-left font-normal">Source</th>
              <th scope="col" className="py-1.5 text-right font-normal">Places</th>
              <th scope="col" className="py-1.5 text-right font-normal">Prospects</th>
              <th scope="col" className="py-1.5 text-right font-normal">Customers</th>
            </tr>
          </thead>
          <tbody>
            {SOURCES.map((s) => {
              const row = stats.data?.sources.find((r) => r.source === s.id)
              const active = s.id === filters.source
              return (
                <tr key={s.id} className="border-t">
                  <th scope="row" className="py-2 text-left font-normal">
                    <button
                      type="button"
                      onClick={() => setFilters({ source: s.id })}
                      aria-pressed={active}
                      className={cn(
                        "inline-flex items-center gap-2 rounded-md underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring",
                        active && "font-semibold",
                      )}
                    >
                      <span className={cn("size-1.5 rounded-full", active ? "bg-primary" : "bg-transparent")} aria-hidden="true" />
                      {s.label}
                    </button>
                  </th>
                  <td className="py-2 text-right">{formatNumber(row?.places)}</td>
                  <td className="py-2 text-right">{formatNumber(row?.prospect)}</td>
                  <td className="py-2 text-right">{row ? formatPercent(row.customersMatched, customers) : "—"}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </section>

      <Separator />

      <section className="flex flex-col gap-2 py-3" aria-labelledby="categories-heading" aria-busy={categories.loading}>
        <SectionHeading id="categories-heading">Top prospect categories</SectionHeading>
        {categories.data?.categories.length ? (
          <ol className="flex flex-col gap-1 px-5">
            {categories.data.categories.map((c) => (
              <li key={c.category} className="relative flex justify-between gap-3 overflow-hidden rounded-md px-2 py-1 text-sm">
                <span
                  className="absolute inset-y-0 left-0 rounded-md opacity-15"
                  style={{ width: `${(c.n / maxCategory) * 100}%`, background: STATUSES[2].color }}
                  aria-hidden="true"
                />
                <span className="relative truncate">{c.category}</span>
                <span className="relative text-muted-foreground tabular-nums">{formatNumber(c.n)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="px-5 text-sm text-muted-foreground">
            {categories.loading ? "Loading…" : "No prospects for this selection."}
          </p>
        )}
        <div className="px-5 pt-1">
          <Button variant="outline" render={<a href={`/api/prospects?source=${filters.source}&${scope}`} download />}>
            <Download data-icon="inline-start" />
            Download prospects (CSV)
          </Button>
        </div>
      </section>

      {meta.data ? (
        <p className="px-5 pt-3 text-xs text-muted-foreground">
          Data loaded {formatDate(meta.data.loaded_at)} · {formatNumber(meta.data.customers)} customers ·{" "}
          {formatNumber(meta.data.places)} places
        </p>
      ) : null}
    </div>
  )
}

function SectionHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="px-5 pb-1 text-sm font-semibold">
      {children}
    </h2>
  )
}

function Dot({ color, ring }: { color: string; ring?: boolean }) {
  return (
    <span
      className={cn("inline-block size-3 shrink-0 rounded-full", ring && "ring-2 ring-background")}
      style={{ background: color }}
      aria-hidden="true"
    />
  )
}

function LayerRow({
  swatch,
  label,
  hint,
  count,
  checked,
  onChange,
}: {
  swatch: ReactNode
  label: string
  hint: string
  count: number | undefined
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 px-5 py-2 hover:bg-muted/60">
      <span className="flex w-10 shrink-0 justify-center">{swatch}</span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">{label}</span>
        <span className="truncate text-xs text-muted-foreground">{hint}</span>
      </span>
      <span className="text-sm text-muted-foreground tabular-nums">{formatNumber(count)}</span>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={`Show ${label.toLowerCase()}`} />
    </label>
  )
}
