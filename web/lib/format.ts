const nf = new Intl.NumberFormat("en-KE")

export const formatNumber = (n: number | null | undefined) => (n === null || n === undefined ? "—" : nf.format(n))

export const formatPercent = (part: number, whole: number) =>
  whole > 0 ? `${((part / whole) * 100).toFixed(part / whole < 0.1 ? 1 : 0)}%` : "—"

export const formatKES = (n: number | null | undefined) =>
  n === null || n === undefined
    ? "—"
    : new Intl.NumberFormat("en-KE", {
        style: "currency",
        currency: "KES",
        currencyDisplay: "code",
        notation: n >= 1_000_000 ? "compact" : "standard",
        maximumFractionDigits: n >= 1_000_000 ? 1 : 0,
      }).format(n)

export const formatDistance = (m: number | null | undefined) =>
  m === null || m === undefined ? "—" : m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`

export const formatDate = (value: string | null | undefined) =>
  value
    ? new Intl.DateTimeFormat("en-KE", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value))
    : "—"

/** Drops phone numbers that a spreadsheet mangled into scientific notation (e.g. "2.54728E+11"). */
export const cleanPhone = (value: string | null | undefined) =>
  value && !/^\d+(\.\d+)?e[+-]?\d+$/i.test(value.trim()) ? value : null

export const titleCase = (value: string | null | undefined) =>
  value ? value.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : ""

export const formatDuration = (seconds: number) => {
  const minutes = Math.max(1, Math.round(seconds / 60))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? `${hours} h ${rest} min` : `${hours} h`
}
