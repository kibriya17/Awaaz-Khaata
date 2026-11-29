/** Products / inventory service — shops/{uid}/products */
import {
  collection,
  doc,
  getDoc,
  getDocs,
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
import type { Product, Unit } from '../types'

const UNITS: Unit[] = ['kg', 'litre', 'piece', 'packet', 'dozen']

function toProduct(id: string, data: DocumentData): Product {
  return {
    id,
    name: typeof data.name === 'string' ? data.name : '',
    aliases: Array.isArray(data.aliases) ? data.aliases.filter((a): a is string => typeof a === 'string') : [],
    price: typeof data.price === 'number' ? data.price : 0,
    unit: UNITS.includes(data.unit as Unit) ? (data.unit as Unit) : 'piece',
    stock: typeof data.stock === 'number' ? data.stock : 0,
    lowStockAt: typeof data.lowStockAt === 'number' ? data.lowStockAt : 0,
    createdAt: data.createdAt ?? null,
    deleted: data.deleted === true,
  }
}

const productsCol = (uid: string) => collection(db, 'shops', uid, 'products')
const productDoc = (uid: string, id: string) => doc(db, 'shops', uid, 'products', id)

export function subscribeProducts(
  uid: string,
  onData: (products: Product[]) => void,
  onError?: (error: Error) => void,
): () => void {
  const q = query(productsCol(uid), where('deleted', '==', false))
  return onSnapshot(
    q,
    (snap) => onData(snap.docs.map((entry) => toProduct(entry.id, entry.data()))),
    (error) => onError?.(error),
  )
}

export async function getProduct(uid: string, productId: string): Promise<Product | null> {
  const snap = await getDoc(productDoc(uid, productId))
  return snap.exists() ? toProduct(snap.id, snap.data()) : null
}

export async function listProducts(uid: string): Promise<Product[]> {
  const snap = await getDocs(query(productsCol(uid), where('deleted', '==', false)))
  return snap.docs.map((entry) => toProduct(entry.id, entry.data()))
}

export interface ProductInput {
  name: string
  aliases: string[]
  price: number
  unit: Unit
  stock: number
  lowStockAt: number
}

function validate(input: ProductInput): ProductInput {
  const name = input.name.trim()
  if (!name) throw new ServiceError('VALIDATION')
  if (!Number.isFinite(input.price) || input.price < 0) throw new ServiceError('VALIDATION')
  if (!Number.isFinite(input.stock)) throw new ServiceError('VALIDATION')
  if (!Number.isFinite(input.lowStockAt) || input.lowStockAt < 0) throw new ServiceError('VALIDATION')
  if (!UNITS.includes(input.unit)) throw new ServiceError('VALIDATION')

  const aliases = Array.from(
    new Set(input.aliases.map((alias) => alias.trim().toLowerCase()).filter(Boolean)),
  ).slice(0, 20)

  return {
    name,
    aliases,
    price: input.price,
    unit: input.unit,
    stock: input.stock,
    lowStockAt: input.lowStockAt,
  }
}

export async function addProduct(uid: string, input: ProductInput): Promise<string> {
  const clean = validate(input)
  const ref = doc(productsCol(uid))
  await setDoc(ref, {
    ...clean,
    createdAt: serverTimestamp(),
    deleted: false,
  })
  await writeAudit(uid, {
    action: 'create',
    targetType: 'product',
    targetId: ref.id,
    before: null,
    after: { ...clean },
  })
  return ref.id
}

export async function updateProduct(
  uid: string,
  productId: string,
  input: ProductInput,
): Promise<void> {
  const clean = validate(input)
  const existing = await getProduct(uid, productId)
  if (!existing || existing.deleted) throw new ServiceError('NOT_FOUND')

  await updateDoc(productDoc(uid, productId), { ...clean })
  await writeAudit(uid, {
    action: 'update',
    targetType: 'product',
    targetId: productId,
    before: {
      name: existing.name,
      aliases: existing.aliases,
      price: existing.price,
      unit: existing.unit,
      stock: existing.stock,
      lowStockAt: existing.lowStockAt,
    },
    after: { ...clean },
  })
}

export async function softDeleteProduct(uid: string, productId: string): Promise<void> {
  const existing = await getProduct(uid, productId)
  if (!existing || existing.deleted) throw new ServiceError('NOT_FOUND')
  await updateDoc(productDoc(uid, productId), { deleted: true })
  await writeAudit(uid, {
    action: 'delete',
    targetType: 'product',
    targetId: productId,
    before: { name: existing.name, stock: existing.stock, price: existing.price },
    after: { deleted: true },
  })
}
