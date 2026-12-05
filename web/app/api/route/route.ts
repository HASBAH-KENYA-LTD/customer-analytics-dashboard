import type { NextRequest } from "next/server"
import type { RouteProfile, RouteResult, RouteStep } from "@/lib/types"

// OSRM-compatible routing. The default is the public OpenStreetMap service run by
// FOSSGIS, fine for light use. Point ROUTING_URL at your own OSRM server for heavy use;
// "{profile}" is replaced with car, foot or bike.
const ROUTING_URL = process.env.ROUTING_URL ?? "https://routing.openstreetmap.de/routed-{profile}/route/v1/driving"
const PROFILES: RouteProfile[] = ["car", "foot", "bike"]

type OsrmStep = {
  name: string
  ref?: string
  distance: number
  duration: number
  maneuver: { type: string; modifier?: string; bearing_after: number; exit?: number; location: [number, number] }
}
type OsrmRoute = {
  distance: number
  duration: number
  geometry: { type: "LineString"; coordinates: [number, number][] }
  legs: { summary: string; steps: OsrmStep[] }[]
}

function parsePoint(value: string | null): [number, number] | null {
  const parts = value?.split(",").map(Number)
  if (!parts || parts.length !== 2 || !parts.every(Number.isFinite)) return null
  const [lng, lat] = parts
  return Math.abs(lng) <= 180 && Math.abs(lat) <= 90 ? [lng, lat] : null
}

const CARDINALS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"]
const cardinal = (bearing: number) => CARDINALS[Math.round(bearing / 45) % 8]
const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`

function instruction(step: OsrmStep, last: boolean): string {
  const road = step.name || step.ref || ""
  const onto = road ? ` onto ${road}` : ""
  const { type, modifier = "straight", bearing_after, exit } = step.maneuver
  if (type === "depart") return `Head ${cardinal(bearing_after)}${road ? ` on ${road}` : ""}`
  if (type === "arrive") return last ? "Arrive at your destination" : `Arrive at stop${road ? ` on ${road}` : ""}`
  if (modifier === "uturn") return `Make a U-turn${onto}`
  switch (type) {
    case "turn":
    case "end of road":
      return modifier === "straight" ? `Continue straight${onto}` : `Turn ${modifier}${onto}`
    case "new name":
      return road ? `Continue onto ${road}` : "Continue"
    case "continue":
      return modifier === "straight" ? `Continue${road ? ` on ${road}` : ""}` : `Keep ${modifier}${onto}`
    case "merge":
      return `Merge${onto}`
    case "on ramp":
      return `Take the ramp${onto}`
    case "off ramp":
      return `Take the exit${onto}`
    case "fork":
      return `Keep ${modifier.includes("left") ? "left" : "right"} at the fork${onto}`
    case "roundabout":
    case "rotary":
      return exit ? `At the roundabout, take the ${ordinal(exit)} exit${onto}` : `Enter the roundabout${onto}`
    case "exit roundabout":
    case "exit rotary":
      return `Exit the roundabout${onto}`
    default:
      return `Continue${onto}`
  }
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const profile = (params.get("profile") ?? "car") as RouteProfile
  const from = parsePoint(params.get("from"))
  const to = parsePoint(params.get("to"))
  if (!PROFILES.includes(profile) || !from || !to) {
    return Response.json({ error: "profile, from and to (lng,lat) are required" }, { status: 400 })
  }

  const url =
    `${ROUTING_URL.replace("{profile}", profile)}/${from.join(",")};${to.join(",")}` +
    "?overview=full&geometries=geojson&steps=true"
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "hasbah-customer-map" },
      signal: AbortSignal.timeout(12_000),
    })
    const body = (await res.json().catch(() => null)) as { code?: string; message?: string; routes?: OsrmRoute[] } | null
    if (body?.code === "NoRoute" || (body?.code === "Ok" && !body.routes?.length)) {
      return Response.json({ error: "No route found between these points." }, { status: 404 })
    }
    if (!res.ok || body?.code !== "Ok" || !body.routes) {
      return Response.json({ error: body?.message ?? "The routing service is unavailable." }, { status: 502 })
    }

    const route = body.routes[0]
    const steps = route.legs.flatMap((leg) => leg.steps)
    const result: RouteResult = {
      profile,
      distance: route.distance,
      duration: route.duration,
      summary: route.legs.map((leg) => leg.summary).filter(Boolean).join(", "),
      geometry: route.geometry.coordinates,
      steps: steps.map<RouteStep>((step, i) => ({
        instruction: instruction(step, i === steps.length - 1),
        type: step.maneuver.type,
        modifier: step.maneuver.modifier ?? null,
        distance: step.distance,
        duration: step.duration,
        location: step.maneuver.location,
      })),
    }
    return Response.json(result)
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError"
    return Response.json(
      { error: timedOut ? "The routing service took too long to answer." : "Couldn't reach the routing service." },
      { status: 502 },
    )
  }
}
