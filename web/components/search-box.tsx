"use client"

import { useAsyncOptions } from "@ui-sdk/react/async-options"
import {
  ComboboxInput as ComboboxInputPrimitive,
  ComboboxStatus,
  createComboboxController,
} from "@ui-sdk/react/combobox"
import { cn } from "cn"
import { MapPin, Search, Store, X } from "lucide-react"
import Image from "next/image"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxItem, ComboboxList } from "@/components/ui/combobox"
import { Separator } from "@/components/ui/separator"
import { STATUSES, type SourceId } from "@/lib/sources"
import type { SearchResult } from "@/lib/types"
import type { MapSelection } from "./map-view"

type Option = { value: string; label: string; result: SearchResult }

type Props = {
  source: SourceId
  onSelect: (selection: MapSelection) => void
  /** "main" is the floating search bar; "field" is the compact input used for directions. */
  variant?: "main" | "field"
  placeholder?: string
  /** Name of what's selected on the map, shown in the bar like Google Maps does. */
  selectedName?: string | null
  /** Whether something is selected, so the clear button can close it. */
  active?: boolean
  onClear?: () => void
  onHome?: () => void
  autoFocus?: boolean
}

export function SearchBox({
  source,
  onSelect,
  variant = "main",
  placeholder = "Search HASBAH customers and places",
  selectedName = null,
  active = false,
  onClear,
  onHome,
  autoFocus,
}: Props) {
  const [controller] = useState(() => createComboboxController<string>())
  const [text, setText] = useState("")
  const anchor = useRef<HTMLDivElement>(null)
  const byValue = useRef(new Map<string, SearchResult>())
  const sourceRef = useRef(source)
  useEffect(() => {
    sourceRef.current = source
  }, [source])

  const results = useAsyncOptions<Option>(
    async (query, { signal }) => {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query)}&source=${sourceRef.current}`, { signal })
      if (!res.ok) throw new Error("Search failed")
      const { results } = (await res.json()) as { results: SearchResult[] }
      return results.map((result) => {
        const value = `${result.kind}:${result.id}`
        byValue.current.set(value, result)
        return { value, label: result.name, result }
      })
    },
    { debounce: 220, minLength: 2 },
  )

  // Mirror the map selection into the bar: its name when something is picked on the
  // map, and an empty bar once it closes.
  const shown = useRef<string | null>(null)
  useEffect(() => {
    if (variant !== "main" || selectedName === shown.current) return
    const previous = shown.current
    shown.current = selectedName
    if (selectedName === null) {
      if (previous !== null) controller.clear({ reason: "imperative" })
    } else if (controller.getQuery() !== selectedName) {
      controller.clear({ reason: "imperative" })
      controller.setQuery(selectedName, { reason: "imperative" })
    }
  }, [variant, selectedName, controller])

  const clear = () => {
    controller.clear({ reason: "imperative" })
    shown.current = null
    onClear?.()
    controller.focus()
  }

  const main = variant === "main"
  const showClear = main && (text.length > 0 || active)

  return (
    <Combobox
      controller={controller}
      items={results.items}
      filter={false}
      status={results.status}
      onQueryChange={(query, details) => {
        setText(query)
        if (details.reason === "input-change" && !details.composing) results.setQuery(query)
      }}
      onValueChange={(value) => {
        const result = typeof value === "string" ? byValue.current.get(value) : undefined
        if (!result) return
        if (main) shown.current = result.name
        onSelect({
          kind: result.kind,
          id: result.id,
          source: result.kind === "place" ? sourceRef.current : undefined,
          name: result.name,
          lng: result.lng,
          lat: result.lat,
          fly: Date.now(),
        })
      }}
    >
      <div
        ref={anchor}
        className={cn(
          "flex items-center transition-shadow",
          main
            ? "h-12 gap-1 rounded-full bg-background pr-1.5 pl-1.5 shadow-float focus-within:shadow-[var(--shadow-float),0_0_0_2px_var(--ring)]"
            : "h-10 gap-2 rounded-xl bg-muted px-3 focus-within:bg-background focus-within:ring-2 focus-within:ring-ring",
        )}
      >
        {main ? (
          <>
            <button
              type="button"
              onClick={onHome}
              className="flex h-9 shrink-0 items-center rounded-full px-2.5 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Hasbah Kenya: show all of Kenya"
              title="Show all of Kenya"
            >
              <Image src="/brand/hkl-mark.png" alt="" width={56} height={19} priority className="h-[19px] w-auto" />
            </button>
            <Separator orientation="vertical" className="h-6" />
          </>
        ) : (
          <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        )}
        <ComboboxInputPrimitive
          aria-label={placeholder}
          placeholder={placeholder}
          autoFocus={autoFocus}
          className={cn(
            "h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground",
            main ? "px-2 text-[15px]" : "text-sm",
          )}
        />
        {main ? (
          showClear ? (
            <Button variant="ghost" size="icon-lg" aria-label="Clear search" onClick={clear}>
              <X />
            </Button>
          ) : (
            <span className="grid size-9 shrink-0 place-items-center text-muted-foreground" aria-hidden="true">
              <Search className="size-5" />
            </span>
          )
        ) : null}
      </div>

      <ComboboxContent anchor={anchor} sideOffset={8} className="max-h-[min(26rem,var(--available-height))]">
        <ComboboxStatus className="px-3 pt-2 pb-1 text-xs text-muted-foreground empty:hidden">
          {(state) => (state.status === "error" ? "Search failed. Try again." : state.loading ? "Searching…" : null)}
        </ComboboxStatus>
        <ComboboxEmpty className="px-3 py-3">
          {(state) =>
            state.query.trim().length >= 2 && !state.loading ? `No customers or places match “${state.query}”.` : null
          }
        </ComboboxEmpty>
        <ComboboxList>
          {(item: Option) => {
            const status = STATUSES.find((s) => s.id === item.result.status)
            const customer = item.result.kind === "customer"
            return (
              <ComboboxItem key={item.value} value={item.value} label={item.label} className="gap-3 py-2">
                <span
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-muted"
                  style={{ color: customer ? "var(--route)" : status?.color }}
                  aria-hidden="true"
                >
                  {customer ? <Store className="size-4" /> : <MapPin className="size-4" />}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{item.label}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {customer ? "HASBAH customer" : (status?.label ?? "Place")}
                    {item.result.detail ? ` · ${item.result.detail}` : ""}
                  </span>
                </span>
              </ComboboxItem>
            )
          }}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
