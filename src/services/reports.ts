/**
 * Reporting helpers — all pure functions over already-loaded transactions so
 * the dashboard and reports screen stay in sync with Firestore snapshots.
 */
import { format, isSameDay, startOfDay, subDays } from 'date-fns'
import { round2 } from '../utils/currency'
import { toDate } from '../utils/dates'
import type { Customer, Transaction } from '../types'

export type ReportPeriod = 'today' | 'week' | 'month'

export function periodStart(period: ReportPeriod): Date {
  const now = new Date()
  if (period === 'week') return startOfDay(subDays(now, 6))
  if (period === 'month') return startOfDay(subDays(now, 29))
  return startOfDay(now)
}

export interface RangeTotals {
  credit: number
  payments: number
  net: number
  entries: number
}

export function summarize(transactions: Transaction[]): RangeTotals {
  let credit = 0
  let payments = 0
  let entries = 0
  for (const tx of transactions) {
    if (tx.deleted) continue
    entries += 1
    if (tx.type === 'credit') credit = round2(credit + tx.amount)
    else payments = round2(payments + tx.amount)
  }
  return { credit, payments, net: round2(credit - payments), entries }
}

export function inPeriod(transactions: Transaction[], period: ReportPeriod): Transaction[] {
  const start = periodStart(period)
  return transactions.filter((tx) => {
    const date = toDate(tx.createdAt)
    return Boolean(date) && (date as Date) >= start
  })
}

export function todayTotals(transactions: Transaction[]): RangeTotals {
  const now = new Date()
  return summarize(
    transactions.filter((tx) => {
      const date = toDate(tx.createdAt)
      return Boolean(date) && isSameDay(date as Date, now)
    }),
  )
}

export interface DayPoint {
  key: string
  label: string
  credit: number
  payment: number
}

/** Daily credit/payment series for the last `days` days (chart data). */
export function dailySeries(transactions: Transaction[], days = 30): DayPoint[] {
  const buckets = new Map<string, DayPoint>()
  const today = startOfDay(new Date())

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = subDays(today, offset)
    const key = format(date, 'yyyy-MM-dd')
    buckets.set(key, { key, label: format(date, 'dd/MM'), credit: 0, payment: 0 })
  }

  for (const tx of transactions) {
    if (tx.deleted) continue
    const date = toDate(tx.createdAt)
    if (!date) continue
    const bucket = buckets.get(format(date, 'yyyy-MM-dd'))
    if (!bucket) continue
    if (tx.type === 'credit') bucket.credit = round2(bucket.credit + tx.amount)
    else bucket.payment = round2(bucket.payment + tx.amount)
  }

  return Array.from(buckets.values())
}

export interface SellerRow {
  name: string
  qty: number
  unit: string
  revenue: number
}

/** Aggregates credit line items into a best-sellers table. */
export function bestSellers(transactions: Transaction[], limit = 5): SellerRow[] {
  const map = new Map<string, SellerRow>()
  for (const tx of transactions) {
    if (tx.deleted || tx.type !== 'credit') continue
    for (const item of tx.items) {
      const key = `${item.name.toLowerCase()}|${item.unit}`
      const row = map.get(key) ?? { name: item.name, qty: 0, unit: item.unit, revenue: 0 }
      row.qty = round2(row.qty + item.qty)
      row.revenue = round2(row.revenue + item.total)
      map.set(key, row)
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, limit)
}

export function topDebtors(customers: Customer[], limit = 5): Customer[] {
  return customers
    .filter((customer) => !customer.deleted && customer.balance > 0)
    .sort((a, b) => b.balance - a.balance)
    .slice(0, limit)
}

/** Rows for the CSV export (header is added by the caller). */
export function transactionsToCsvRows(transactions: Transaction[]): (string | number)[][] {
  return transactions.map((tx) => {
    const date = toDate(tx.createdAt)
    const items = tx.items
      .map((item) => `${item.qty} ${item.unit} ${item.name} @ ${item.price}`)
      .join(' | ')
    return [
      date ? format(date, 'dd/MM/yyyy HH:mm') : '',
      tx.type === 'credit' ? 'credit' : 'payment',
      tx.customerName,
      items,
      round2(tx.amount),
      tx.note,
      tx.deleted ? 'deleted' : '',
    ]
  })
}
