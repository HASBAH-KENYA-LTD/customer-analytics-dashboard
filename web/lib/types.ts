import type { SourceId, StatusId } from "./sources"

export type SearchResult = {
  kind: "customer" | "place"
  id: string
  name: string
  detail: string
  status?: StatusId
  lat: number
  lng: number
}

export type SourceStats = {
  source: SourceId
  places: number
  matched: number
  possible: number
  prospect: number
  customersMatched: number
  customersPossible: number
}

export type Stats = { customers: number; sources: SourceStats[] }

export type MatchedCustomer = {
  id: string
  name: string
  code: string | null
  category: string | null
  region: string | null
  route: string | null
  lat: number
  lng: number
}

export type PlaceDetail = {
  kind: "place"
  id: string
  source: SourceId
  source_id: string
  name: string | null
  category: string | null
  category_detail: string | null
  phone: string | null
  address: string | null
  locality: string | null
  region: string | null
  confidence: number | null
  lat: number
  lng: number
  status: StatusId
  distance_m: number | null
  name_sim: number | null
  score: number | null
  nearest_m: number | null
  area_region: string | null
  in_area: boolean
  customer: MatchedCustomer | null
}

export type CoverageEntry = {
  source: SourceId
  status: StatusId
  distance_m: number | null
  name_sim: number | null
  id: string
  name: string | null
  category: string | null
  lat: number
  lng: number
}

export type CustomerDetail = {
  kind: "customer"
  id: string
  code: string | null
  name: string
  classification: string | null
  category: string | null
  sub_category: string | null
  customer_type: string | null
  channel: string | null
  region: string | null
  territory: string | null
  route: string | null
  location_name: string | null
  rep_category: string | null
  serviced_by: string | null
  status: string | null
  verification: string | null
  phone: string | null
  address: string | null
  total_value: number | null
  total_visits: number | null
  first_sale_at: string | null
  last_sale_at: string | null
  last_visit_at: string | null
  created_at: string | null
  lat: number
  lng: number
  coverage: CoverageEntry[]
}

export type FeatureDetail = PlaceDetail | CustomerDetail

export type RouteProfile = "car" | "foot" | "bike"

export type RouteStep = {
  instruction: string
  type: string
  modifier: string | null
  distance: number
  duration: number
  location: [number, number]
}

export type RouteResult = {
  profile: RouteProfile
  distance: number
  duration: number
  summary: string
  geometry: [number, number][]
  steps: RouteStep[]
}

/** A start or end point for directions. */
export type Waypoint = { name: string; lng: number; lat: number }

export type Bounds = [[number, number], [number, number]]

export type RegionBounds = { region: string; customers: number; bounds: Bounds }
