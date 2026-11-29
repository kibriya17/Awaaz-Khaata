import type { Customer, Lang, Product, Shop, Unit } from '../types'

/* -------------------------------------------------------------------------- */
/* context                                                                    */
/* -------------------------------------------------------------------------- */

export interface AgentContext {
  uid: string
  shop: Shop
  customers: Customer[]
  products: Product[]
  lang: Lang
}

/* -------------------------------------------------------------------------- */
/* drafts (NOTHING is saved until the shopkeeper taps Save)                    */
/* -------------------------------------------------------------------------- */

export interface AgentItem {
  productId: string
  name: string
  qty: number
  unit: Unit
  price: number
  total: number
}

export type DraftWarning = 'stock_low' | 'advance' | 'no_phone'

export interface CreditDraft {
  kind: 'credit'
  customerId: string
  customerName: string
  nickname: string
  phone: string
  items: AgentItem[]
  amount: number
  note: string
  previousBalance: number
  newBalance: number
  warnings: DraftWarning[]
}

export interface PaymentDraft {
  kind: 'payment'
  customerId: string
  customerName: string
  nickname: string
  phone: string
  amount: number
  note: string
  previousBalance: number
  newBalance: number
  warnings: DraftWarning[]
}

export interface CustomerDraft {
  kind: 'new_customer'
  name: string
  nickname: string
  phone: string
}

export interface ProductDraft {
  kind: 'new_product'
  name: string
  aliases: string[]
  price: number
  unit: Unit
  stock: number
  lowStockAt: number
}

export interface ProductSnapshot {
  id: string
  name: string
  aliases: string[]
  price: number
  unit: Unit
  stock: number
  lowStockAt: number
}

export interface ProductUpdateDraft {
  kind: 'update_product'
  product: ProductSnapshot
  price?: number
  stock?: number
}

export interface WhatsAppDraft {
  kind: 'whatsapp'
  customerId: string
  customerName: string
  nickname: string
  phone: string
  messageKind: 'receipt' | 'reminder' | 'payment'
  message: string
}

export type Draft =
  | CreditDraft
  | PaymentDraft
  | CustomerDraft
  | ProductDraft
  | ProductUpdateDraft
  | WhatsAppDraft

/* -------------------------------------------------------------------------- */
/* UI requests                                                                */
/* -------------------------------------------------------------------------- */

export type AgentScreen =
  | 'home'
  | 'customers'
  | 'customer_detail'
  | 'products'
  | 'reports'
  | 'settings'

export interface NavigationRequest {
  screen: AgentScreen
  customerId?: string
}

export interface Clarification {
  question: string
  options: string[]
}

export interface AgentRunResult {
  reply: string
  transcript: string
  draft: Draft | null
  clarification: Clarification | null
  navigation: NavigationRequest | null
}

/** Everything the model is allowed to know about a customer. */
export interface CustomerSnippet {
  id: string
  name: string
  nickname: string
  phoneLast4: string
  balance: number
}

/** Everything the model is allowed to know about a product. */
export interface ProductSnippet {
  id: string
  name: string
  aliases: string[]
  price: number
  unit: Unit
  stock: number
}
