/** Currency + quantity formatting. PKR, grouped as "Rs 1,720". */

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

/** Always Latin digits so amounts stay scannable inside Urdu text. */
export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0
  const sign = safe < 0 ? '-' : ''
  const grouped = Math.abs(round2(safe)).toLocaleString('en-PK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })
  return `${sign}Rs ${grouped}`
}

/** Short form for chart axes: 1.2k, 35k, 1.1M. */
export function formatCompact(value: number): string {
  const abs = Math.abs(value)
  if (abs >= 1_000_000) return `${round2(value / 1_000_000)}M`
  if (abs >= 1_000) return `${round2(value / 1_000)}k`
  return `${round2(value)}`
}

/** Quantity without trailing zeros: 2 kg, 0.5 kg, 12 piece. */
export function formatQty(value: number): string {
  const safe = Number.isFinite(value) ? value : 0
  return `${round2(safe)}`
}

/** Parses a user-typed amount/qty; returns NaN for garbage. */
export function parseNumber(input: string): number {
  const cleaned = input.replace(/[^0-9.-]/g, '')
  if (!cleaned) return Number.NaN
  return Number.parseFloat(cleaned)
}
