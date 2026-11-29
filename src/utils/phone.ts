/**
 * Pakistani phone number helpers.
 * Storage format is E.164 (`+923001234567`); users type `0300 1234567`.
 */

/** Returns an E.164 number, or `null` when the input is not a valid PK mobile. */
export function normalizePhone(input: string): string | null {
  const raw = (input ?? '').trim()
  if (!raw) return null

  let digits = raw.replace(/[^\d]/g, '')
  if (!digits) return null

  if (digits.startsWith('0092')) digits = digits.slice(2)
  if (digits.startsWith('92') && digits.length === 12) return `+${digits}`
  if (digits.startsWith('0') && digits.length === 11) return `+92${digits.slice(1)}`
  if (digits.startsWith('3') && digits.length === 10) return `+92${digits}`
  return null
}

/** `+923001234567` -> `+92 300 1234567` */
export function formatPhone(e164: string): string {
  if (!e164) return ''
  const digits = e164.replace(/[^\d]/g, '')
  if (digits.startsWith('92') && digits.length === 12) {
    return `+92 ${digits.slice(2, 5)} ${digits.slice(5)}`
  }
  return e164
}

/** Safe to show on a confirmation card: `+92 300 *** 567`. */
export function maskPhone(e164: string): string {
  const digits = (e164 ?? '').replace(/[^\d]/g, '')
  if (digits.length < 8) return e164 ?? ''
  const cc = digits.startsWith('92') ? '+92 ' : ''
  const body = cc ? digits.slice(2) : digits
  return `${cc}${body.slice(0, 3)} *** ${body.slice(-3)}`
}

/** Digits only, for wa.me links (no `+`, no spaces). */
export function whatsappNumber(e164: string): string {
  return (e164 ?? '').replace(/[^\d]/g, '')
}
