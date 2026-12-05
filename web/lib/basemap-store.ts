"use client"

import { useSyncExternalStore } from "react"
import { BASEMAPS, DEFAULT_BASEMAPS } from "./basemaps"

/** The map style picked for each app theme, remembered in this browser. */
export type BasemapChoice = { light: string; dark: string }

const KEY = "basemaps"
const listeners = new Set<() => void>()
let cached: BasemapChoice | null = null

function read(): BasemapChoice {
  if (cached) return cached
  let stored: Partial<BasemapChoice> = {}
  try {
    stored = JSON.parse(localStorage.getItem(KEY) ?? "{}")
  } catch {}
  const valid = (id: unknown): id is string => BASEMAPS.some((b) => b.id === id)
  cached = {
    light: valid(stored.light) ? stored.light : DEFAULT_BASEMAPS.light,
    dark: valid(stored.dark) ? stored.dark : DEFAULT_BASEMAPS.dark,
  }
  return cached
}

export function setBasemapChoice(update: Partial<BasemapChoice>) {
  cached = { ...read(), ...update }
  try {
    localStorage.setItem(KEY, JSON.stringify(cached))
  } catch {}
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const serverChoice: BasemapChoice = { ...DEFAULT_BASEMAPS }

export function useBasemapChoice(): BasemapChoice {
  return useSyncExternalStore(subscribe, read, () => serverChoice)
}
