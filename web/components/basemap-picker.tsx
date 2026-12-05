"use client"

import { cn } from "cn"
import { Check, Layers } from "lucide-react"
import Image from "next/image"
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import type { BasemapChoice } from "@/lib/basemap-store"
import { BASEMAP_GROUPS, BASEMAPS, type Basemap, getBasemap } from "@/lib/basemaps"

type Props = {
  theme: "light" | "dark"
  choice: BasemapChoice
  onPick: (basemap: Basemap) => void
}

export function BasemapPicker({ theme, choice, onPick }: Props) {
  const current = getBasemap(choice[theme])
  return (
    <Popover>
      <PopoverTrigger
        render={<button type="button" />}
        aria-label={`Map style: ${current.label}. Change map style`}
        className="relative block size-16 overflow-hidden rounded-xl shadow-float ring-2 ring-background outline-none focus-visible:ring-ring"
      >
        <Thumb basemap={current} className="size-full" />
        <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-linear-to-t from-black/75 to-transparent px-1.5 pt-4 pb-1 text-[11px] font-medium text-white">
          <Layers className="size-3" aria-hidden="true" />
          Layers
        </span>
      </PopoverTrigger>
      <PopoverContent side="top" align="start" sideOffset={10} className="w-[23rem] gap-4">
        <PopoverHeader>
          <PopoverTitle>Map style</PopoverTitle>
          <PopoverDescription>Light and dark mode each keep their own map. Satellite works in both.</PopoverDescription>
        </PopoverHeader>
        {BASEMAP_GROUPS.map((group) => (
          <section key={group.id} className="flex flex-col gap-2" aria-label={`${group.label} maps`}>
            <h3 className="text-xs font-medium text-muted-foreground">{group.label}</h3>
            <div className="grid grid-cols-4 gap-x-2 gap-y-3">
              {BASEMAPS.filter((b) => b.group === group.id).map((b) => {
                const selected = b.id === current.id
                return (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => onPick(b)}
                    className="group flex min-w-0 flex-col items-center gap-1.5 outline-none"
                  >
                    <span
                      className={cn(
                        "relative block aspect-[4/3] w-full overflow-hidden rounded-lg ring-1 ring-border transition-shadow group-hover:ring-2 group-hover:ring-foreground/30 group-focus-visible:ring-2 group-focus-visible:ring-ring",
                        selected && "ring-2 ring-primary group-hover:ring-primary",
                      )}
                    >
                      <Thumb basemap={b} className="size-full" />
                      {selected ? (
                        <span className="absolute top-1 right-1 grid size-4 place-items-center rounded-full bg-primary text-primary-foreground">
                          <Check className="size-3" aria-hidden="true" />
                        </span>
                      ) : null}
                    </span>
                    <span className={cn("w-full truncate text-center text-xs", selected ? "font-semibold text-primary" : "text-foreground")}>
                      {b.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </PopoverContent>
    </Popover>
  )
}

function Thumb({ basemap, className }: { basemap: Basemap; className?: string }) {
  return (
    <Image
      src={`/basemaps/${basemap.id}.jpg`}
      alt=""
      width={128}
      height={96}
      // Small pre-rendered previews; serve them as they are.
      unoptimized
      className={cn("object-cover", basemap.tone === "dark" ? "bg-neutral-800" : "bg-neutral-200", className)}
    />
  )
}
