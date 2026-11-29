/**
 * Demo data for judges.
 *
 * Writes everything in ONE Firestore batch so the dashboard looks real
 * immediately: 12 customers (including two "Aslam"s), 15 kiryana products with
 * Urdu aliases, and 60 back-dated transactions across the last 30 days.
 *
 * Balances and stock are computed from the generated entries, so the ledger is
 * internally consistent. Safe by construction: it refuses to run on a shop that
 * already has customers (Firestore rules block hard deletes anyway).
 */
import { collection, doc, getDocs, limit, query, Timestamp, writeBatch } from 'firebase/firestore'
import { subDays } from 'date-fns'
import { db } from '../services/firebase'
import { round2 } from '../utils/currency'
import type { Unit } from '../types'

export interface SeedResult {
  customers: number
  products: number
  transactions: number
}

/** The seed button only appears for the account named in VITE_DEMO_EMAIL. */
export function isDemoAccount(email: string | null | undefined): boolean {
  const demo = import.meta.env.VITE_DEMO_EMAIL?.trim().toLowerCase()
  return Boolean(demo && email && email.toLowerCase() === demo)
}

interface SeedProduct {
  name: string
  aliases: string[]
  price: number
  unit: Unit
  stock: number
  lowStockAt: number
}

const SEED_PRODUCTS: SeedProduct[] = [
  { name: 'چینی', aliases: ['cheeni', 'chini', 'sugar'], price: 160, unit: 'kg', stock: 40, lowStockAt: 10 },
  { name: 'آٹا', aliases: ['atta', 'flour'], price: 1250, unit: 'packet', stock: 12, lowStockAt: 3 },
  { name: 'دودھ', aliases: ['doodh', 'milk'], price: 240, unit: 'litre', stock: 30, lowStockAt: 10 },
  { name: 'چاول', aliases: ['chawal', 'rice'], price: 320, unit: 'kg', stock: 50, lowStockAt: 15 },
  { name: 'دال چنا', aliases: ['dal chana', 'chana dal'], price: 260, unit: 'kg', stock: 35, lowStockAt: 10 },
  { name: 'دال ماش', aliases: ['dal mash', 'mash dal'], price: 340, unit: 'kg', stock: 25, lowStockAt: 8 },
  { name: 'گھی', aliases: ['ghee', 'banaspati'], price: 620, unit: 'kg', stock: 10, lowStockAt: 3 },
  { name: 'کھانا پکانے کا تیل', aliases: ['oil', 'cooking oil', 'tail'], price: 520, unit: 'litre', stock: 18, lowStockAt: 5 },
  { name: 'چائے پتی', aliases: ['chai patti', 'tea', 'chai'], price: 650, unit: 'packet', stock: 14, lowStockAt: 4 },
  { name: 'نمک', aliases: ['namak', 'salt'], price: 60, unit: 'kg', stock: 30, lowStockAt: 8 },
  { name: 'انڈے', aliases: ['anday', 'eggs', 'anda'], price: 330, unit: 'dozen', stock: 8, lowStockAt: 3 },
  { name: 'صابن', aliases: ['sabun', 'soap'], price: 120, unit: 'piece', stock: 24, lowStockAt: 6 },
  { name: 'سرف', aliases: ['surf', 'washing powder'], price: 480, unit: 'packet', stock: 9, lowStockAt: 3 },
  { name: 'بسکٹ', aliases: ['biscuit', 'biskut'], price: 60, unit: 'packet', stock: 40, lowStockAt: 10 },
  { name: 'میدہ', aliases: ['maida', 'fine flour'], price: 150, unit: 'kg', stock: 20, lowStockAt: 6 },
]

interface SeedCustomer {
  name: string
  nickname: string
  phone: string
}

const SEED_CUSTOMERS: SeedCustomer[] = [
  { name: 'اسلم', nickname: 'دودھ والا', phone: '+923001111111' },
  { name: 'اسلم', nickname: 'درزی', phone: '+923002222222' },
  { name: 'بلال', nickname: '', phone: '+923013333333' },
  { name: 'حمزہ', nickname: 'اسٹیشنری والا', phone: '+923204444444' },
  { name: 'فاطمہ بی بی', nickname: '', phone: '' },
  { name: 'کریم', nickname: 'مکینک', phone: '+923125555555' },
  { name: 'صادق', nickname: '', phone: '+923216666666' },
  { name: 'نسیم', nickname: 'استاد', phone: '+923337777777' },
  { name: 'راشد', nickname: '', phone: '+923458888888' },
  { name: 'زبیر', nickname: 'پلمبر', phone: '+923009999999' },
  { name: 'اقراء', nickname: '', phone: '+923111234567' },
  { name: 'وقاص', nickname: 'رکشہ والا', phone: '' },
]

interface SeedTx {
  customerIndex: number
  type: 'credit' | 'payment'
  items: { productIndex: number; qty: number }[]
  amount: number
  date: Date
  note: string
}

/** Deterministic PRNG so re-running the seed produces the same demo shop. */
function createRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

function later(a: Date | null, b: Date): Date {
  return a && a > b ? a : b
}

export async function seedDemoData(uid: string): Promise<SeedResult> {
  const existing = await getDocs(query(collection(db, 'shops', uid, 'customers'), limit(1)))
  if (!existing.empty) throw new Error('already_seeded')

  const now = new Date()
  const random = createRandom(20261129)

  const sold = SEED_PRODUCTS.map(() => 0)
  const balances = SEED_CUSTOMERS.map(() => 0)
  const lastPayment: (Date | null)[] = SEED_CUSTOMERS.map(() => null)
  const lastActivity: (Date | null)[] = SEED_CUSTOMERS.map(() => null)
  const transactions: SeedTx[] = []

  for (let i = 0; i < 60; i += 1) {
    const dayOffset = Math.floor(random() * 30)
    const date = new Date(now)
    date.setDate(now.getDate() - dayOffset)
    date.setHours(9 + Math.floor(random() * 11), Math.floor(random() * 60), 0, 0)

    // Payments only for customers 3..11, so the first three stay overdue.
    if (random() < 0.3) {
      const customerIndex = 3 + Math.floor(random() * (SEED_CUSTOMERS.length - 3))
      const maxPay = Math.min(balances[customerIndex], 2500)
      if (maxPay >= 150) {
        const amount = Math.round((100 + random() * (maxPay - 100)) / 10) * 10
        balances[customerIndex] = round2(balances[customerIndex] - amount)
        transactions.push({
          customerIndex,
          type: 'payment',
          items: [],
          amount,
          date,
          note: 'وصولی',
        })
        lastPayment[customerIndex] = later(lastPayment[customerIndex], date)
        lastActivity[customerIndex] = later(lastActivity[customerIndex], date)
        continue
      }
    }

    const customerIndex = Math.floor(random() * SEED_CUSTOMERS.length)
    const itemCount = 1 + Math.floor(random() * 2)
    const chosen = new Set<number>()
    const items: { productIndex: number; qty: number }[] = []
    let amount = 0

    for (let k = 0; k < itemCount; k += 1) {
      const productIndex = Math.floor(random() * SEED_PRODUCTS.length)
      if (chosen.has(productIndex)) continue
      chosen.add(productIndex)
      const product = SEED_PRODUCTS[productIndex]
      const qty = product.unit === 'dozen' ? 1 + Math.floor(random() * 2) : round2(1 + random() * 2)
      items.push({ productIndex, qty })
      sold[productIndex] = round2(sold[productIndex] + qty)
      amount = round2(amount + qty * product.price)
    }

    if (!items.length) continue
    balances[customerIndex] = round2(balances[customerIndex] + amount)
    transactions.push({ customerIndex, type: 'credit', items, amount, date, note: '' })
    lastActivity[customerIndex] = later(lastActivity[customerIndex], date)
  }

  // Guarantee the first three customers have an overdue balance.
  ;[0, 1, 2].forEach((customerIndex, index) => {
    if (balances[customerIndex] > 0) return
    const productIndex = index % SEED_PRODUCTS.length
    const product = SEED_PRODUCTS[productIndex]
    const qty = 2
    const date = subDays(now, 24 - index)
    date.setHours(11, 30, 0, 0)
    const amount = round2(qty * product.price)
    sold[productIndex] = round2(sold[productIndex] + qty)
    balances[customerIndex] = amount
    lastActivity[customerIndex] = later(lastActivity[customerIndex], date)
    transactions.push({
      customerIndex,
      type: 'credit',
      items: [{ productIndex, qty }],
      amount,
      date,
      note: '',
    })
  })

  transactions.sort((a, b) => a.date.getTime() - b.date.getTime())

  const batch = writeBatch(db)
  const auditEntry = (
    action: string,
    targetType: string,
    targetId: string,
    after: Record<string, unknown>,
    createdAt: Timestamp,
  ) => ({
    action,
    targetType,
    targetId,
    before: null,
    after,
    createdAt,
  })

  const customersCol = collection(db, 'shops', uid, 'customers')
  const productsCol = collection(db, 'shops', uid, 'products')
  const txCol = collection(db, 'shops', uid, 'transactions')
  const auditCol = collection(db, 'shops', uid, 'auditLog')

  const customerRefs = SEED_CUSTOMERS.map((customer, index) => {
    const ref = doc(customersCol)
    const createdAt = Timestamp.fromDate(subDays(now, 45))
    batch.set(ref, {
      name: customer.name,
      nickname: customer.nickname,
      phone: customer.phone,
      balance: round2(balances[index]),
      lastPaymentAt: lastPayment[index] ? Timestamp.fromDate(lastPayment[index] as Date) : null,
      lastActivityAt: lastActivity[index] ? Timestamp.fromDate(lastActivity[index] as Date) : null,
      createdAt,
      deleted: false,
    })
    batch.set(
      doc(auditCol),
      auditEntry('create', 'customer', ref.id, { name: customer.name }, createdAt),
    )
    return ref
  })

  const productRefs = SEED_PRODUCTS.map((product, index) => {
    const ref = doc(productsCol)
    const createdAt = Timestamp.fromDate(subDays(now, 60))
    // Force two products low so the dashboard shows stock alerts.
    const stock = index === 10 ? 2 : index === 12 ? 1 : Math.max(0, round2(product.stock - sold[index]))
    batch.set(ref, {
      name: product.name,
      aliases: product.aliases,
      price: product.price,
      unit: product.unit,
      stock,
      lowStockAt: product.lowStockAt,
      createdAt,
      deleted: false,
    })
    batch.set(doc(auditCol), auditEntry('create', 'product', ref.id, { name: product.name }, createdAt))
    return ref
  })

  for (const tx of transactions) {
    const ref = doc(txCol)
    const customer = SEED_CUSTOMERS[tx.customerIndex]
    const items = tx.items.map((line) => {
      const product = SEED_PRODUCTS[line.productIndex]
      return {
        productId: productRefs[line.productIndex].id,
        name: product.name,
        qty: line.qty,
        unit: product.unit,
        price: product.price,
        total: round2(line.qty * product.price),
      }
    })
    const createdAt = Timestamp.fromDate(tx.date)
    batch.set(ref, {
      customerId: customerRefs[tx.customerIndex].id,
      customerName: customer.name,
      type: tx.type,
      items,
      amount: tx.amount,
      note: tx.note,
      source: 'manual',
      transcript: '',
      createdAt,
      editedAt: null,
      deleted: false,
    })
    batch.set(
      doc(auditCol),
      auditEntry('create', 'transaction', ref.id, { type: tx.type, amount: tx.amount }, createdAt),
    )
  }

  await batch.commit()

  return {
    customers: SEED_CUSTOMERS.length,
    products: SEED_PRODUCTS.length,
    transactions: transactions.length,
  }
}
