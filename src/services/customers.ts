/** Customers service — shops/{uid}/customers */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit as fbLimit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore'
import { db } from './firebase'
import { writeAudit } from './audit'
import { ServiceError } from './errors'
import { normalizePhone } from '../utils/phone'
import type { Customer } from '../types'

function toCustomer(id: string, data: DocumentData): Customer {
  return {
    id,
    name: typeof data.name === 'string' ? data.name : '',
    nickname: typeof data.nickname === 'string' ? data.nickname : '',
    phone: typeof data.phone === 'string' ? data.phone : '',
    balance: typeof data.balance === 'number' ? data.balance : 0,
    lastPaymentAt: data.lastPaymentAt ?? null,
    lastActivityAt: data.lastActivityAt ?? null,
    createdAt: data.createdAt ?? null,
    deleted: data.deleted === true,
  }
}

const customersCol = (uid: string) => collection(db, 'shops', uid, 'customers')
const customerDoc = (uid: string, id: string) => doc(db, 'shops', uid, 'customers', id)

/** Live list of active customers (sorted in the UI, so no composite index needed). */
export function subscribeCustomers(
  uid: string,
  onData: (customers: Customer[]) => void,
  onError?: (error: Error) => void,
): () => void {
  const q = query(customersCol(uid), where('deleted', '==', false))
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((entry) => toCustomer(entry.id, entry.data()))),
    (error) => onError?.(error),
  )
}

export function subscribeCustomer(
  uid: string,
  customerId: string,
  onData: (customer: Customer | null) => void,
  onError?: (error: Error) => void,
): () => void {
  return onSnapshot(
    customerDoc(uid, customerId),
    (snap) =>
      onData(snap.exists() && snap.data().deleted !== true ? toCustomer(snap.id, snap.data()) : null),
    (error) => onError?.(error),
  )
}

export async function getCustomer(uid: string, customerId: string): Promise<Customer | null> {
  const snap = await getDoc(customerDoc(uid, customerId))
  return snap.exists() ? toCustomer(snap.id, snap.data()) : null
}

/**
 * Phone numbers are unique per shop. Soft-deleted customers release their
 * number so the shopkeeper can re-add the same person.
 */
export async function assertPhoneAvailable(
  uid: string,
  phone: string,
  ignoreCustomerId?: string,
): Promise<void> {
  if (!phone) return
  const snap = await getDocs(query(customersCol(uid), where('phone', '==', phone), fbLimit(10)))
  const clash = snap.docs.find(
    (entry) => entry.id !== ignoreCustomerId && entry.data().deleted !== true,
  )
  if (clash) throw new ServiceError('PHONE_EXISTS')
}

export interface CustomerInput {
  name: string
  nickname?: string
  phone?: string
}

export async function addCustomer(uid: string, input: CustomerInput): Promise<string> {
  const name = input.name.trim()
  if (name.length < 1) throw new ServiceError('VALIDATION')

  let phone = ''
  if (input.phone?.trim()) {
    const normalized = normalizePhone(input.phone)
    if (!normalized) throw new ServiceError('PHONE_INVALID')
    phone = normalized
    await assertPhoneAvailable(uid, phone)
  }

  const ref = doc(customersCol(uid))
  const payload = {
    name,
    nickname: (input.nickname ?? '').trim(),
    phone,
    balance: 0,
    lastPaymentAt: null,
    lastActivityAt: null,
    createdAt: serverTimestamp(),
    deleted: false,
  }
  await setDoc(ref, payload)
  await writeAudit(uid, {
    action: 'create',
    targetType: 'customer',
    targetId: ref.id,
    before: null,
    after: { name, nickname: payload.nickname, phone, balance: 0 },
  })
  return ref.id
}

export async function updateCustomer(
  uid: string,
  customerId: string,
  input: CustomerInput,
): Promise<void> {
  const name = input.name.trim()
  if (name.length < 1) throw new ServiceError('VALIDATION')

  const existing = await getCustomer(uid, customerId)
  if (!existing || existing.deleted) throw new ServiceError('NOT_FOUND')

  let phone = existing.phone
  if ((input.phone ?? '') !== existing.phone) {
    if (!input.phone?.trim()) {
      phone = ''
    } else {
      const normalized = normalizePhone(input.phone)
      if (!normalized) throw new ServiceError('PHONE_INVALID')
      await assertPhoneAvailable(uid, normalized, customerId)
      phone = normalized
    }
  }

  const nickname = (input.nickname ?? '').trim()
  await updateDoc(customerDoc(uid, customerId), { name, nickname, phone })
  await writeAudit(uid, {
    action: 'update',
    targetType: 'customer',
    targetId: customerId,
    before: { name: existing.name, nickname: existing.nickname, phone: existing.phone },
    after: { name, nickname, phone },
  })
}

export interface CustomerDraft {
  name: string
  nickname?: string
  phone?: string
}

/** Soft delete: the document stays for the ledger history and audit trail. */
export async function softDeleteCustomer(uid: string, customerId: string): Promise<void> {
  const existing = await getCustomer(uid, customerId)
  if (!existing || existing.deleted) throw new ServiceError('NOT_FOUND')
  await updateDoc(customerDoc(uid, customerId), { deleted: true })
  await writeAudit(uid, {
    action: 'delete',
    targetType: 'customer',
    targetId: customerId,
    before: { name: existing.name, balance: existing.balance },
    after: { deleted: true },
  })
}

