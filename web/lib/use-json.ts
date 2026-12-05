"use client"

import { useEffect, useState } from "react"

type Settled<T> = { url: string | null; data: T | null; error: string | null }

// Keeps the last response while the next one loads, so figures don't flash.
export function useJson<T>(url: string | null) {
  const [settled, setSettled] = useState<Settled<T>>({ url: null, data: null, error: null })

  useEffect(() => {
    if (!url) return
    const controller = new AbortController()
    fetch(url, { signal: controller.signal })
      .then(async (res) => {
        const body = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`)
        setSettled({ url, data: body as T, error: null })
      })
      .catch((error: Error) => {
        if (error.name === "AbortError") return
        setSettled((s) => ({ url, data: s.data, error: error.message }))
      })
    return () => controller.abort()
  }, [url])

  if (!url) return { data: null, error: null, loading: false }
  return {
    data: settled.data,
    error: settled.url === url ? settled.error : null,
    loading: settled.url !== url,
  }
}
