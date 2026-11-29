/**
 * Transactions service — the heart of the ledger.
 *
 * Invariants (all enforced inside one Firestore transaction):
 *   credit  : customer.balance += amount, product.stock -= qty per line
 *   payment : customer.balance -= amount (negative balance = advance)
 *   delete  : exactly reverses the above; the document stays (soft delete)
 *   restore : re-applies the effects of a soft-deleted entry
 *   edit    : applies only the difference, so balance/stock never drift
 *
 * Every mutation also writes an audit log entry.
 */
import {
  collection,
  doc,
  getDocs,
  limit as fbLimit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  where,
  type DocumentData,
  type DocumentSnapshot,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { db } from './firebase'
import { auditData } from './audit'
import { ServiceError } from './errors'
import { round2 } from '../utils/currency'
import type { Transaction, TxItem, TxSource, TxType } from '../types'

/* -------------------------------------------------------------------------- */
/* mapping + helpers                                                          */
/* -------------------------------------------------------------------------- */

function toTxItem(raw: DocumentData): TxItem {
  return {
    productId: typeof raw.productId === 'string' ? raw.productId : '',
    name: typeof raw.name === 'string' ? raw.name : '',
    qty: typeof raw.qty === 'number' ? raw.qty : 0,
    unit: typeof raw.unit === 'string' ? raw.unit : 'piece',
    price: typeof raw.price === 'number' ? raw.price : 0,
    total: typeof raw.total === 'number' ? raw.total : 0,
  }
}

function toTransaction(entry: QueryDocumentSnapshot<DocumentData> | DocumentSnapshot<DocumentData>): Transaction {
  const data = entry.data() ?? {}
  const items = Array.isArray(data.items) ? data.items.map(toTxItem) : []
  return {
    id: entry.id,
    customerId: typeof data.customerId === 'string' ? data.customerId : '',
    customerName: typeof data.customerName === 'string' ? data.customerName : '',
    type: data.type === 'payment' ? 'payment' : 'credit',
    items,
    amount: typeof data.amount === 'number' ? data.amount : 0,
    note: typeof data.note === 'string' ? data.note : '',
    source: data.source === 'voice' ? 'voice' : 'manual',
    transcript: typeof data.transcript === 'string' ? data.transcript : '',
    createdAt: data.createdAt ?? null,
    editedAt: data.editedAt ?? null,
    deleted: data.deleted === true,
  }
}

/** Newest first, without needing a Firestore composite index. */
function sortNewestFirst(list: Transaction[]): Transaction[] {
  return [...list].sort((a, b) => {
    const aTime = a.createdAt?.toMillis?.() ?? 0
    const bTime = b.createdAt?.toMillis?.() ?? 0
    return bTime - aTime
  })
}

/** Sums quantities per product so a line list deducts stock exactly once per product. */
function quantitiesByProduct(items: TxItem[]): Map<string, number> {
  const map = new Map<string, number>()
  for (const item of items) {
    if (!item.productId) continue
    map.set(item.productId, round2((map.get(item.productId) ?? 0) + item.qty))
  }
  return map
}

export interface TxItemInput {
  productId?: string
  name: string
  qty: number
  unit: string
  price: number
}

function normalizeItems(input: TxItemInput[]): TxItem[] {
  const items = input
    .map((item) => {
      const qty = round2(item.qty)
      const price = round2(item.price)
      return {
        productId: item.productId ?? '',
        name: item.name.trim(),
        qty,
        unit: item.unit,
        price,
        total: round2(qty * price),
      }
    })
    .filter((item) => item.name.length > 0 && item.qty > 0)

  if (!items.length) throw new ServiceError('VALIDATION')
  return items
}

const customerRef = (uid: string, id: string) => doc(db, 'shops', uid, 'customers', id)
const productRef = (uid: string, id: string) => doc(db, 'shops', uid, 'products', id)
const txRef = (uid: string, id: string) => doc(db, 'shops', uid, 'transactions', id)
const txCol = (uid: string) => collection(db, 'shops', uid, 'transactions')
const auditRef = (uid: string) => doc(collection(db, 'shops', uid, 'auditLog'))

/** Reads a customer inside a transaction and fails loudly if it is missing/deleted. */
async function readCustomer(
  trx: Parameters<Parameters<typeof runTransaction>[1]>[0],
  uid: string,
  customerId: string,
): Promise<{ balance: number; name: string }> {
  const snap = await trx.get(customerRef(uid, customerId))
  const data = snap.data()
  if (!snap.exists() || !data || data.deleted === true) throw new ServiceError('NOT_FOUND')
  return { balance: Number(data.balance) || 0, name: String(data.name ?? '') }
}

async function readProducts(
  trx: Parameters<Parameters<typeof runTransaction>[1]>[0],
  uid: string,
  productIds: Iterable<string>,
): Promise<Map<string, DocumentSnapshot<DocumentData>>> {
  const snaps = new Map<string, DocumentSnapshot<DocumentData>>()
  for (const productId of productIds) {
    // All reads happen before the first write (Firestore transaction rule).
    snaps.set(productId, await trx.get(productRef(uid, productId)))
  }
  return snaps
}

/* -------------------------------------------------------------------------- */
/* subscriptions                                                              */
/* -------------------------------------------------------------------------- */

export function subscribeRecentTransactions(
  uid: string,
  max: number,
  onData: (transactions: Transaction[]) => void,
  onError?: (error: Error) => void,
): () => void {
  const q = query(txCol(uid), orderBy('createdAt', 'desc'), fbLimit(max))
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((entry) => toTransaction(entry))),
    (error) => onError?.(error),
  )
}

/**
 * Live entries since a date (dashboard chart, reports).
 *
 * Deliberately filters only `createdAt`: a range filter plus an equality filter
 * would need a composite index, and soft-deleted rows are cheap to drop in the
 * UI aggregations.
 */
export function subscribeTransactionsSince(
  uid: string,
  since: Date,
  onData: (transactions: Transaction[]) => void,
  onError?: (error: Error) => void,
): () => void {
  const q = query(
    txCol(uid),
    where('createdAt', '>=', Timestamp.fromDate(since)),
    orderBy('createdAt', 'desc'),
    fbLimit(600),
  )
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((entry) => toTransaction(entry))),
    (error) => onError?.(error),
  )
}

export function subscribeCustomerTransactions(
  uid: string,
  customerId: string,
  onData: (transactions: Transaction[]) => void,
  onError?: (error: Error) => void,
): () => void {
  // Equality only, sorted here: filtering + ordering on different fields would
  // require a composite index that a fresh project does not have yet.
  const q = query(txCol(uid), where('customerId', '==', customerId), fbLimit(200))
  return onSnapshot(
    q,
    (snap) => onData(sortNewestFirst(snap.docs.map((entry) => toTransaction(entry)))),
    (error) => onError?.(error),
  )
}

/* -------------------------------------------------------------------------- */
/* one-off reads (agent tools)                                                */
/* -------------------------------------------------------------------------- */

/** All non-deleted entries created since a date — used by the report tools. */
export async function fetchTransactionsSince(
  uid: string,
  since: Date,
  max = 500,
): Promise<Transaction[]> {
  const q = query(
    txCol(uid),
    where('createdAt', '>=', Timestamp.fromDate(since)),
    orderBy('createdAt', 'desc'),
    fbLimit(max),
  )
  const snap = await getDocs(q)
  return snap.docs.map((entry) => toTransaction(entry)).filter((tx) => !tx.deleted)
}

/** Latest entries for one customer (history tool and WhatsApp receipts). */
export async function fetchCustomerTransactions(
  uid: string,
  customerId: string,
  max = 20,
): Promise<Transaction[]> {
  const q = query(txCol(uid), where('customerId', '==', customerId), fbLimit(200))
  const snap = await getDocs(q)
  return sortNewestFirst(snap.docs.map((entry) => toTransaction(entry))).slice(0, max)
}

/* -------------------------------------------------------------------------- */
/* writes                                                                     */
/* -------------------------------------------------------------------------- */

export interface SaveCreditInput {
  customerId: string
  items: TxItemInput[]
  note?: string
  source: TxSource
  transcript?: string
}

export interface SavePaymentInput {
  customerId: string
  amount: number
  note?: string
  source: TxSource
  transcript?: string
}

export interface SaveResult {
  txId: string
  amount: number
  newBalance: number
}

/** Saves a credit entry: transaction doc + balance + stock + audit, atomically. */
export async function saveCredit(uid: string, input: SaveCreditInput): Promise<SaveResult> {
  const items = normalizeItems(input.items)
  const amount = round2(items.reduce((sum, item) => sum + item.total, 0))
  const newTx = doc(txCol(uid))
  const qtyByProduct = quantitiesByProduct(items)
  let newBalance = 0

  await runTransaction(db, async (trx) => {
    const customer = await readCustomer(trx, uid, input.customerId)
    const productSnaps = await readProducts(trx, uid, qtyByProduct.keys())

    newBalance = round2(customer.balance + amount)

    trx.set(newTx, {
      customerId: input.customerId,
      customerName: customer.name,
      type: 'credit' satisfies TxType,
      items,
      amount,
      note: (input.note ?? '').trim(),
      source: input.source,
      transcript: input.transcript ?? '',
      createdAt: serverTimestamp(),
      editedAt: null,
      deleted: false,
    })

    trx.update(customerRef(uid, input.customerId), {
      balance: newBalance,
      lastActivityAt: serverTimestamp(),
    })

    for (const [productId, qty] of qtyByProduct) {
      const snap = productSnaps.get(productId)
      if (!snap?.exists()) continue
      const stock = Number(snap.data()?.stock) || 0
      // Stock may go negative — we warn in the UI instead of blocking the sale.
      trx.update(productRef(uid, productId), { stock: round2(stock - qty) })
    }

    trx.set(
      auditRef(uid),
      auditData({
        action: 'create',
        targetType: 'transaction',
        targetId: newTx.id,
        before: { balance: customer.balance },
        after: { type: 'credit', amount, balance: newBalance, items },
      }),
    )
  })

  return { txId: newTx.id, amount, newBalance }
}

/** Saves a payment: balance decreases; a negative balance is shown as "Advance". */
export async function savePayment(uid: string, input: SavePaymentInput): Promise<SaveResult> {
  const amount = round2(input.amount)
  if (!Number.isFinite(amount) || amount <= 0) throw new ServiceError('VALIDATION')

  const newTx = doc(txCol(uid))
  let newBalance = 0

  await runTransaction(db, async (trx) => {
    const customer = await readCustomer(trx, uid, input.customerId)
    newBalance = round2(customer.balance - amount)

    trx.set(newTx, {
      customerId: input.customerId,
      customerName: customer.name,
      type: 'payment' satisfies TxType,
      items: [],
      amount,
      note: (input.note ?? '').trim(),
      source: input.source,
      transcript: input.transcript ?? '',
      createdAt: serverTimestamp(),
      editedAt: null,
      deleted: false,
    })

    trx.update(customerRef(uid, input.customerId), {
      balance: newBalance,
      lastPaymentAt: serverTimestamp(),
      lastActivityAt: serverTimestamp(),
    })

    trx.set(
      auditRef(uid),
      auditData({
        action: 'create',
        targetType: 'transaction',
        targetId: newTx.id,
        before: { balance: customer.balance },
        after: { type: 'payment', amount, balance: newBalance },
      }),
    )
  })

  return { txId: newTx.id, amount, newBalance }
}

/**
 * Soft delete / restore. Both directions reverse or re-apply balance and stock
 * and write an audit entry, so the ledger can always be reconstructed.
 */
async function setDeleted(uid: string, transactionId: string, deleted: boolean): Promise<void> {
  const ref = txRef(uid, transactionId)

  await runTransaction(db, async (trx) => {
    const snap = await trx.get(ref)
    if (!snap.exists()) throw new ServiceError('NOT_FOUND')

    const data = snap.data()
    const alreadyDeleted = data.deleted === true
    if (alreadyDeleted === deleted) throw new ServiceError('ALREADY_DELETED')

    const type: TxType = data.type === 'payment' ? 'payment' : 'credit'
    const amount = Number(data.amount) || 0
    const items: TxItem[] = Array.isArray(data.items) ? data.items.map(toTxItem) : []
    const customerId = String(data.customerId ?? '')

    const customerSnap = await trx.get(customerRef(uid, customerId))
    const qtyByProduct = quantitiesByProduct(items)
    const productSnaps = await readProducts(trx, uid, qtyByProduct.keys())

    // removing a credit lowers what the customer owes; removing a payment raises it
    const balanceDelta = (type === 'credit' ? -1 : 1) * amount
    const previousBalance = Number(customerSnap.data()?.balance) || 0

    trx.update(ref, { deleted, editedAt: serverTimestamp() })

    if (customerSnap.exists() && customerSnap.data()?.deleted !== true) {
      trx.update(customerRef(uid, customerId), {
        balance: round2(previousBalance + (deleted ? balanceDelta : -balanceDelta)),
        lastActivityAt: serverTimestamp(),
      })
    }

    if (type === 'credit') {
      for (const [productId, qty] of qtyByProduct) {
        const productSnap = productSnaps.get(productId)
        if (!productSnap?.exists()) continue
        const stock = Number(productSnap.data()?.stock) || 0
        // deleting a credit puts the goods back; restoring takes them out again
        trx.update(productRef(uid, productId), { stock: round2(stock + (deleted ? qty : -qty)) })
      }
    }

    trx.set(
      auditRef(uid),
      auditData({
        action: deleted ? 'delete' : 'restore',
        targetType: 'transaction',
        targetId: transactionId,
        before: { deleted: alreadyDeleted, balance: previousBalance },
        after: {
          deleted,
          balance: round2(previousBalance + (deleted ? balanceDelta : -balanceDelta)),
        },
      }),
    )
  })
}

export function deleteTransaction(uid: string, transactionId: string): Promise<void> {
  return setDeleted(uid, transactionId, true)
}

export function restoreTransaction(uid: string, transactionId: string): Promise<void> {
  return setDeleted(uid, transactionId, false)
}

export interface EditTransactionInput {
  items?: TxItemInput[]
  amount?: number
  note?: string
}

/** Edits a saved entry by applying only the difference to balance and stock. */
export async function editTransaction(
  uid: string,
  transactionId: string,
  input: EditTransactionInput,
): Promise<void> {
  const ref = txRef(uid, transactionId)

  await runTransaction(db, async (trx) => {
    const snap = await trx.get(ref)
    if (!snap.exists()) throw new ServiceError('NOT_FOUND')

    const data = snap.data()
    if (data.deleted === true) throw new ServiceError('NOT_FOUND')

    const type: TxType = data.type === 'payment' ? 'payment' : 'credit'
    const oldItems: TxItem[] = Array.isArray(data.items) ? data.items.map(toTxItem) : []
    const oldAmount = Number(data.amount) || 0

    const nextItems = type === 'credit' ? normalizeItems(input.items ?? oldItems) : []
    const nextAmount =
      type === 'credit'
        ? round2(nextItems.reduce((sum, item) => sum + item.total, 0))
        : round2(input.amount ?? oldAmount)

    if (nextAmount <= 0) throw new ServiceError('VALIDATION')

    const customerId = String(data.customerId ?? '')
    const customerSnap = await trx.get(customerRef(uid, customerId))

    const oldQty = quantitiesByProduct(oldItems)
    const newQty = quantitiesByProduct(nextItems)
    const productIds = new Set<string>([...oldQty.keys(), ...newQty.keys()])
    const productSnaps = await readProducts(trx, uid, productIds)

    const previousBalance = Number(customerSnap.data()?.balance) || 0
    // credit raises the balance, payment lowers it
    const balanceDelta = (type === 'credit' ? 1 : -1) * (nextAmount - oldAmount)

    trx.update(ref, {
      items: nextItems,
      amount: nextAmount,
      note: (input.note ?? data.note ?? '').trim(),
      editedAt: serverTimestamp(),
    })

    if (customerSnap.exists() && customerSnap.data()?.deleted !== true) {
      trx.update(customerRef(uid, customerId), {
        balance: round2(previousBalance + balanceDelta),
        lastActivityAt: serverTimestamp(),
      })
    }

    if (type === 'credit') {
      for (const productId of productIds) {
        const productSnap = productSnaps.get(productId)
        if (!productSnap?.exists()) continue
        const stock = Number(productSnap.data()?.stock) || 0
        // put back what the old line took, take out what the new line takes
        const delta = (oldQty.get(productId) ?? 0) - (newQty.get(productId) ?? 0)
        trx.update(productRef(uid, productId), { stock: round2(stock + delta) })
      }
    }

    trx.set(
      auditRef(uid),
      auditData({
        action: 'update',
        targetType: 'transaction',
        targetId: transactionId,
        before: { amount: oldAmount, items: oldItems, balance: previousBalance },
        after: {
          amount: nextAmount,
          items: nextItems,
          balance: round2(previousBalance + balanceDelta),
        },
      }),
    )
  })
}
