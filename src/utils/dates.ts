/** Date helpers: Pakistani display format and reminder/overdue maths. */
import { differenceInCalendarDays, format, isValid, startOfDay, subDays } from 'date-fns'
import type { Timestamp } from 'firebase/firestore'

/** dd/MM/yyyy — the format shopkeepers read in Pakistan. */
export function formatDate(value: Timestamp | Date | null | undefined): string {
  const date = toDate(value)
  if (!date) return '—'
  return format(date, 'dd/MM/yyyy')
}

export function formatDateTime(value: Timestamp | Date | null | undefined): string {
  const date = toDate(value)
  if (!date) return '—'
  return format(date, 'dd/MM/yyyy, h:mm a')
}

export function formatDayLabel(value: Timestamp | Date | null | undefined): string {
  const date = toDate(value)
  if (!date) return '—'
  return format(date, 'dd MMM yyyy')
}

export function toDate(value: Timestamp | Date | null | undefined): Date | null {
  if (!value) return null
  if (value instanceof Date) return isValid(value) ? value : null
  if (typeof value.toDate === 'function') {
    const date = value.toDate()
    return isValid(date) ? date : null
  }
  return null
}

/** Whole calendar days between a timestamp and now. */
export function daysSince(value: Timestamp | Date | null | undefined): number | null {
  const date = toDate(value)
  if (!date) return null
  return differenceInCalendarDays(new Date(), date)
}

/**
 * A customer is "overdue" when they owe money and have not paid within the
 * shop's reminder window (default 15 days).
 */
export function isReminderDue(
  lastPaymentAt: Timestamp | Date | null | undefined,
  createdAt: Timestamp | Date | null | undefined,
  reminderDays: number,
  balance: number,
): boolean {
  if (balance <= 0) return false
  const reference = toDate(lastPaymentAt) ?? toDate(createdAt)
  if (!reference) return false
  return differenceInCalendarDays(new Date(), reference) >= reminderDays
}

export function startOfDayDate(daysAgo = 0): Date {
  return startOfDay(subDays(new Date(), daysAgo))
}
