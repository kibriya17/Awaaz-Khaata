/**
 * Global domain types shared across services, agent tools and screens.
 * Firestore documents are stored flat; these interfaces mirror the data model
 * described in the README.
 */
import type { Timestamp } from 'firebase/firestore'

export type Lang = 'ur' | 'en'
export type Theme = 'light' | 'dark' | 'system'
export type Unit = 'kg' | 'litre' | 'piece' | 'packet' | 'dozen'
export type TxType = 'credit' | 'payment'
export type TxSource = 'voice' | 'manual'

export interface ShopTemplates {
  receipt: string
  reminder: string
  payment: string
}

export interface Shop {
  id: string
  name: string
  ownerName: string
  language: Lang
  theme: Theme
  voiceReplies: boolean
  reminderDays: number
  templates: ShopTemplates
  onboardingComplete: boolean
  createdAt: Timestamp | null
}

export interface Customer {
  id: string
  name: string
  nickname: string
  phone: string
  balance: number
  lastPaymentAt: Timestamp | null
  lastActivityAt: Timestamp | null
  createdAt: Timestamp | null
  deleted: boolean
}

export interface Product {
  id: string
  name: string
  aliases: string[]
  price: number
  unit: Unit
  stock: number
  lowStockAt: number
  createdAt: Timestamp | null
  deleted: boolean
}

export interface TxItem {
  productId: string
  name: string
  qty: number
  unit: string
  price: number
  total: number
}

export interface Transaction {
  id: string
  customerId: string
  customerName: string
  type: TxType
  items: TxItem[]
  amount: number
  note: string
  source: TxSource
  transcript: string
  createdAt: Timestamp | null
  editedAt: Timestamp | null
  deleted: boolean
}

export type AuditAction = 'create' | 'update' | 'delete' | 'restore'
export type AuditTarget = 'transaction' | 'customer' | 'product' | 'shop'

export interface AuditEntry {
  id: string
  action: AuditAction
  targetType: AuditTarget
  targetId: string
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  createdAt: Timestamp | null
}
