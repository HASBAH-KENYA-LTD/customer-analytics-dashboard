"use client"

import { Moon, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Toggle } from "@/components/ui/toggle"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { titleCase } from "@/lib/format"
import { REGIONS, SOURCES, isSource } from "@/lib/sources"
import type { MapFilters } from "./map-view"

const REGION_ITEMS = [{ value: "all", label: "All regions" }, ...REGIONS.map((r) => ({ value: r, label: titleCase(r) }))]

type Props = {
  filters: MapFilters
  setFilters: (update: Partial<MapFilters>) => void
  theme: "light" | "dark"
  onToggleTheme: () => void
}

export function MapControls({ filters, setFilters, theme, onToggleTheme }: Props) {
  return (
    <div className="map-topbar">
      <div className="no-scrollbar -my-1 flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1 pr-6 [mask-image:linear-gradient(to_right,black_calc(100%-1.5rem),transparent)]">
        <ToggleGroup
          aria-label="Place data to compare with"
          variant="chip"
          deselectable={false}
          value={[filters.source]}
          onValueChange={(value) => isSource(value[0]) && setFilters({ source: value[0] })}
        >
          {SOURCES.map((s) => (
            <ToggleGroupItem key={s.id} value={s.id} className="px-3.5">
              {s.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <span className="h-5 w-px shrink-0 bg-foreground/15" aria-hidden="true" />

        <Select
          items={REGION_ITEMS}
          value={filters.region}
          onValueChange={(value) => setFilters({ region: typeof value === "string" ? value : "all" })}
        >
          <SelectTrigger
            aria-label="Region"
            className="h-8 shrink-0 rounded-full border-border bg-background px-3.5 font-medium shadow-sm hover:bg-muted"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false} align="start">
            <SelectGroup>
              {REGION_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>

        <Toggle
          variant="chip"
          className="shrink-0 px-3.5"
          pressed={filters.areaOnly}
          onPressedChange={(areaOnly) => setFilters({ areaOnly })}
        >
          Near customers
        </Toggle>
        <Toggle
          variant="chip"
          className="shrink-0 px-3.5"
          pressed={filters.colorByCoverage}
          onPressedChange={(colorByCoverage) => setFilters({ colorByCoverage })}
        >
          Coverage colours
        </Toggle>
      </div>

      <div className="flex shrink-0 items-center">
        <Tooltip>
          <TooltipTrigger
            render={<Button variant="outline" size="icon-lg" />}
            className="border-transparent bg-background shadow-float dark:bg-background"
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            onClick={onToggleTheme}
          >
            {theme === "dark" ? <Sun /> : <Moon />}
          </TooltipTrigger>
          <TooltipContent side="bottom" sideOffset={6}>
            {theme === "dark" ? "Light theme" : "Dark theme"}
          </TooltipContent>
        </Tooltip>
      </div>
    </div>
  )
}
