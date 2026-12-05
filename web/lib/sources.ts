export const SOURCES = [
  { id: "fsq", label: "Foursquare", short: "FSQ", coverageKey: "cf" },
  { id: "osm", label: "OpenStreetMap", short: "OSM", coverageKey: "co" },
  { id: "overture", label: "Overture", short: "Overture", coverageKey: "cv" },
] as const

export type SourceId = (typeof SOURCES)[number]["id"]

export const STATUSES = [
  { id: "matched", code: "m", label: "Already a customer", color: "#0f9d76" },
  { id: "possible", code: "p", label: "Possible match", color: "#e8a20c" },
  { id: "prospect", code: "x", label: "Prospect", color: "#d6336c" },
] as const

export type StatusId = (typeof STATUSES)[number]["id"]

export const CUSTOMER_COLOR = "#1a73e8"
export const REGIONS = ["NAIROBI", "KISUMU", "MOMBASA", "NAKURU", "NYERI"] as const

export function isSource(value: unknown): value is SourceId {
  return SOURCES.some((s) => s.id === value)
}

export function sourceLabel(id: string) {
  return SOURCES.find((s) => s.id === id)?.label ?? id
}
