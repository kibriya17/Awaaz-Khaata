import { describe, expect, it } from 'vitest'
import type { Timestamp } from 'firebase/firestore'
import { bestSellers, dailySeries, summarize, transactionsToCsvRows } from './reports'
import type { Transaction, TxItem } from '../types'

const stamp = (date: Date): Timestamp => ({ toDate: () => date }) as unknown as Timestamp

function makeTx(overrides: Partial<Transaction> & { date: Date }): Transaction {
  const { date, ...rest } = overrides
  const items: TxItem[] = rest.items ?? []
  return {
    id: rest.id ?? Math.random().toString(36).slice(2),
    customerId: rest.customerId ?? 'c1',
    customerName: rest.customerName ?? 'Aslam',
    type: rest.type ?? 'credit',
    items,
    amount: rest.amount ?? 0,
    note: rest.note ?? '',
    source: rest.source ?? 'manual',
    transcript: rest.transcript ?? '',
    createdAt: stamp(date),
    editedAt: null,
    deleted: rest.deleted ?? false,
  }
}

describe('reports', () => {
  it('summarises credit and payments, skipping deleted entries', () => {
    const now = new Date()
    const totals = summarize([
      makeTx({ date: now, type: 'credit', amount: 1000 }),
      makeTx({ date: now, type: 'payment', amount: 400 }),
      makeTx({ date: now, type: 'credit', amount: 999, deleted: true }),
    ])
    expect(totals.credit).toBe(1000)
    expect(totals.payments).toBe(400)
    expect(totals.net).toBe(600)
    expect(totals.entries).toBe(2)
  })

  it('buckets the chart series by day', () => {
    const today = new Date()
    const series = dailySeries(
      [
        makeTx({ date: today, type: 'credit', amount: 500 }),
        makeTx({ date: today, type: 'payment', amount: 200 }),
      ],
      30,
    )
    expect(series).toHaveLength(30)
    expect(series[29].credit).toBe(500)
    expect(series[29].payment).toBe(200)
  })

  it('aggregates best sellers from credit line items', () => {
    const now = new Date()
    const sellers = bestSellers([
      makeTx({
        date: now,
        type: 'credit',
        amount: 320,
        items: [{ productId: 'p1', name: 'چینی', qty: 2, unit: 'kg', price: 160, total: 320 }],
      }),
      makeTx({
        date: now,
        type: 'credit',
        amount: 480,
        items: [{ productId: 'p1', name: 'چینی', qty: 3, unit: 'kg', price: 160, total: 480 }],
      }),
    ])
    expect(sellers[0]).toMatchObject({ name: 'چینی', qty: 5, revenue: 800 })
  })

  it('exports CSV rows with item details', () => {
    const rows = transactionsToCsvRows([
      makeTx({
        date: new Date(2026, 10, 20, 14, 5),
        type: 'credit',
        amount: 320,
        note: 'test',
        items: [{ productId: 'p1', name: 'چینی', qty: 2, unit: 'kg', price: 160, total: 320 }],
      }),
    ])
    expect(rows[0][0]).toBe('20/11/2026 14:05')
    expect(rows[0][1]).toBe('credit')
    expect(rows[0][3]).toContain('2 kg چینی')
  })
})
