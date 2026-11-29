/**
 * Tool implementations.
 *
 * READ tools hit Firestore (or the in-memory context).
 * DRAFT tools only build a `Draft` object; they never write.
 */
import { fetchCustomerTransactions, fetchTransactionsSince } from '../services/transactions'
import { buildReceiptMessage, buildReminderMessage, buildPaymentMessage, fillTemplate } from '../services/whatsapp'
import { round2 } from '../utils/currency'
import { daysSince, isReminderDue } from '../utils/dates'
import { normalizeText, rankMatches } from '../utils/fuzzyMatch'
import { normalizePhone } from '../utils/phone'
import type { Customer, Product, Unit } from '../types'
import type {
  AgentContext,
  AgentItem,
  Clarification,
  Draft,
  DraftWarning,
  NavigationRequest,
  ProductSnapshot,
} from './types'

export interface ToolOutcome {
  result: Record<string, unknown>
  draft?: Draft
  clarification?: Clarification
  navigation?: NavigationRequest
}

const UNITS: Unit[] = ['kg', 'litre', 'piece', 'packet', 'dozen']

function asUnit(value: unknown, fallback: Unit): Unit {
  return UNITS.includes(value as Unit) ? (value as Unit) : fallback
}

function asNumber(value: unknown): number | null {
  const number = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(number) ? number : null
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function customerSummary(customer: Customer) {
  return {
    id: customer.id,
    name: customer.name,
    nickname: customer.nickname,
    phoneLast4: customer.phone ? customer.phone.slice(-4) : '',
    balance: customer.balance,
  }
}

function productSnapshot(product: Product): ProductSnapshot {
  return {
    id: product.id,
    name: product.name,
    aliases: product.aliases,
    price: product.price,
    unit: product.unit,
    stock: product.stock,
    lowStockAt: product.lowStockAt,
  }
}

function findCustomerById(context: AgentContext, id: string): Customer | undefined {
  return context.customers.find((customer) => customer.id === id && !customer.deleted)
}

/* -------------------------------------------------------------------------- */
/* read tools                                                                 */
/* -------------------------------------------------------------------------- */

function findCustomer(context: AgentContext, query: string) {
  const clean = query.trim()
  const digits = clean.replace(/\D/g, '')

  // Phone digits win over name matching: "0300 123" should hit the right person.
  if (digits.length >= 3) {
    const phoneMatches = context.customers.filter(
      (customer) => !customer.deleted && customer.phone.replace(/\D/g, '').endsWith(digits),
    )
    if (phoneMatches.length) {
      return phoneMatches.map(customerSummary)
    }
  }

  const ranked = rankMatches(
    clean,
    context.customers.filter((customer) => !customer.deleted),
    (customer) => [
      customer.name,
      customer.nickname,
      normalizeText(customer.name),
      normalizeText(customer.nickname),
    ],
    0.55,
  )

  return ranked.slice(0, 5).map(({ item, score }) => ({
    ...customerSummary(item),
    confidence: round2(score),
  }))
}

async function customerHistory(context: AgentContext, customerId: string, limit: number) {
  const customer = findCustomerById(context, customerId)
  if (!customer) return { error: 'customer_not_found' }

  const transactions = await fetchCustomerTransactions(context.uid, customerId, limit)
  return {
    customer: customerSummary(customer),
    entries: transactions.map((tx) => ({
      type: tx.type,
      amount: tx.amount,
      note: tx.note,
      date: tx.createdAt?.toDate?.().toISOString?.() ?? null,
      deleted: tx.deleted,
    })),
  }
}

async function report(context: AgentContext, period: string) {
  const now = new Date()
  const start = new Date(now)
  if (period === 'week') start.setDate(now.getDate() - 6)
  else if (period === 'month') start.setDate(now.getDate() - 29)
  start.setHours(0, 0, 0, 0)

  const transactions = await fetchTransactionsSince(context.uid, start, 1000)
  let credit = 0
  let payments = 0
  for (const tx of transactions) {
    if (tx.deleted) continue
    if (tx.type === 'credit') credit = round2(credit + tx.amount)
    else payments = round2(payments + tx.amount)
  }
  return { period, creditGiven: credit, paymentsReceived: payments, entries: transactions.length }
}

function overdueCustomers(context: AgentContext) {
  const days = context.shop.reminderDays || 15
  const list = context.customers
    .filter((customer) => !customer.deleted && customer.balance > 0)
    .filter((customer) =>
      isReminderDue(customer.lastPaymentAt, customer.createdAt, days, customer.balance),
    )
    .map((customer) => ({
      ...customerSummary(customer),
      daysSincePayment: daysSince(customer.lastPaymentAt ?? customer.createdAt),
    }))
    .sort((a, b) => b.balance - a.balance)
    .slice(0, 20)
  return { reminderDays: days, count: list.length, customers: list }
}

function lowStock(context: AgentContext) {
  const products = context.products
    .filter((product) => !product.deleted && product.stock <= product.lowStockAt)
    .map((product) => ({
      id: product.id,
      name: product.name,
      stock: product.stock,
      lowStockAt: product.lowStockAt,
      unit: product.unit,
    }))
    .slice(0, 30)
  return { count: products.length, products }
}

/* -------------------------------------------------------------------------- */
/* draft tools                                                                */
/* -------------------------------------------------------------------------- */

interface RawDraftItem {
  productId?: unknown
  name?: unknown
  qty?: unknown
  unit?: unknown
  price?: unknown
}

function buildCredit(context: AgentContext, args: Record<string, unknown>): ToolOutcome {
  const customer = findCustomerById(context, asString(args.customerId))
  if (!customer) return { result: { error: 'customer_not_found' } }

  const rawItems = Array.isArray(args.items) ? (args.items as RawDraftItem[]) : []
  if (!rawItems.length) return { result: { error: 'no_items' } }

  const items: AgentItem[] = []
  const warnings: DraftWarning[] = []

  for (const raw of rawItems) {
    const productId = asString(raw.productId)
    const product = productId ? context.products.find((p) => p.id === productId && !p.deleted) : undefined
    const name = asString(raw.name) || product?.name || ''
    const qty = asNumber(raw.qty)
    let price = asNumber(raw.price)

    if (!name || qty === null || qty <= 0) {
      return { result: { error: 'invalid_item', item: name || null } }
    }
    if (price === null || price <= 0) price = product?.price ?? null
    if (price === null || price <= 0) {
      // Never invent prices — ask the shopkeeper.
      return { result: { error: 'missing_price', item: name } }
    }

    const unit = asUnit(raw.unit, product?.unit ?? 'piece')
    if (product && qty > product.stock) warnings.push('stock_low')

    items.push({
      productId: product?.id ?? '',
      name: product?.name ?? name,
      qty: round2(qty),
      unit,
      price: round2(price),
      total: round2(qty * price),
    })
  }

  const amount = round2(items.reduce((sum, item) => sum + item.total, 0))
  const previousBalance = customer.balance
  const newBalance = round2(previousBalance + amount)
  if (!customer.phone) warnings.push('no_phone')

  return {
    result: {
      drafted: true,
      kind: 'credit',
      customer: customerSummary(customer),
      amount,
      newBalance,
      awaiting: 'shopkeeper_confirmation',
    },
    draft: {
      kind: 'credit',
      customerId: customer.id,
      customerName: customer.name,
      nickname: customer.nickname,
      phone: customer.phone,
      items,
      amount,
      note: asString(args.note),
      previousBalance,
      newBalance,
      warnings: Array.from(new Set(warnings)),
    },
  }
}

function buildPayment(context: AgentContext, args: Record<string, unknown>): ToolOutcome {
  const customer = findCustomerById(context, asString(args.customerId))
  if (!customer) return { result: { error: 'customer_not_found' } }

  const amount = asNumber(args.amount)
  if (amount === null || amount <= 0) return { result: { error: 'invalid_amount' } }

  const warnings: DraftWarning[] = []
  const newBalance = round2(customer.balance - amount)
  if (newBalance < 0) warnings.push('advance')
  if (!customer.phone) warnings.push('no_phone')

  return {
    result: {
      drafted: true,
      kind: 'payment',
      customer: customerSummary(customer),
      amount: round2(amount),
      newBalance,
      awaiting: 'shopkeeper_confirmation',
    },
    draft: {
      kind: 'payment',
      customerId: customer.id,
      customerName: customer.name,
      nickname: customer.nickname,
      phone: customer.phone,
      amount: round2(amount),
      note: asString(args.note),
      previousBalance: customer.balance,
      newBalance,
      warnings: Array.from(new Set(warnings)),
    },
  }
}

function buildNewCustomer(context: AgentContext, args: Record<string, unknown>): ToolOutcome {
  const name = asString(args.name)
  if (!name) return { result: { error: 'invalid_name' } }

  const rawPhone = asString(args.phone)
  let phone = ''
  if (rawPhone) {
    const normalized = normalizePhone(rawPhone)
    if (!normalized) return { result: { error: 'invalid_phone', phone: rawPhone } }
    phone = normalized

    const clash = context.customers.find(
      (customer) => !customer.deleted && customer.phone === normalized,
    )
    if (clash) {
      return { result: { error: 'phone_exists', customer: customerSummary(clash) } }
    }
  }

  return {
    result: { drafted: true, kind: 'new_customer', name, phone, awaiting: 'shopkeeper_confirmation' },
    draft: {
      kind: 'new_customer',
      name,
      nickname: asString(args.nickname),
      phone,
    },
  }
}

function buildNewProduct(context: AgentContext, args: Record<string, unknown>): ToolOutcome {
  const name = asString(args.name)
  const price = asNumber(args.price)
  if (!name) return { result: { error: 'invalid_name' } }
  if (price === null || price <= 0) return { result: { error: 'missing_price', item: name } }

  const unit = asUnit(args.unit, 'piece')
  const stock = asNumber(args.stock) ?? 0
  const aliases = Array.isArray(args.aliases)
    ? args.aliases.map((alias) => asString(alias)).filter(Boolean)
    : []

  const duplicate = context.products.find(
    (product) => !product.deleted && normalizeText(product.name) === normalizeText(name),
  )
  if (duplicate) {
    return { result: { error: 'product_exists', product: productSnapshot(duplicate) } }
  }

  return {
    result: { drafted: true, kind: 'new_product', name, price, unit, stock, awaiting: 'shopkeeper_confirmation' },
    draft: {
      kind: 'new_product',
      name,
      aliases,
      price: round2(price),
      unit,
      stock: round2(stock),
      lowStockAt: 5,
    },
  }
}

function buildUpdateProduct(context: AgentContext, args: Record<string, unknown>): ToolOutcome {
  const product = context.products.find((item) => item.id === asString(args.productId) && !item.deleted)
  if (!product) return { result: { error: 'product_not_found' } }

  const price = asNumber(args.price)
  const stock = asNumber(args.stock)
  if (price === null && stock === null) return { result: { error: 'nothing_to_change' } }
  if (price !== null && price <= 0) return { result: { error: 'invalid_price' } }

  return {
    result: { drafted: true, kind: 'update_product', product: productSnapshot(product), awaiting: 'shopkeeper_confirmation' },
    draft: {
      kind: 'update_product',
      product: productSnapshot(product),
      price: price === null ? undefined : round2(price),
      stock: stock === null ? undefined : round2(stock),
    },
  }
}

async function buildWhatsApp(
  context: AgentContext,
  args: Record<string, unknown>,
): Promise<ToolOutcome> {
  const customer = findCustomerById(context, asString(args.customerId))
  if (!customer) return { result: { error: 'customer_not_found' } }

  const kindArg = asString(args.kind)
  const kind = kindArg === 'reminder' || kindArg === 'payment' ? kindArg : 'receipt'
  const shopName = context.shop.name
  const templates = context.shop.templates

  let message: string
  if (kind === 'receipt') {
    const [latest] = await fetchCustomerTransactions(context.uid, customer.id, 1)
    if (!latest) return { result: { error: 'no_transactions' } }
    message =
      latest.type === 'credit'
        ? buildReceiptMessage({
            template: templates.receipt,
            customerName: customer.name,
            shopName,
            items: latest.items,
            amount: latest.amount,
            balance: customer.balance,
          })
        : buildPaymentMessage({
            template: templates.payment,
            customerName: customer.name,
            shopName,
            amount: latest.amount,
            balance: customer.balance,
          })
  } else if (kind === 'reminder') {
    message = buildReminderMessage({
      template: templates.reminder,
      customerName: customer.name,
      shopName,
      balance: customer.balance,
    })
  } else {
    const [latestPayment] = await fetchCustomerTransactions(context.uid, customer.id, 5)
    message = buildPaymentMessage({
      template: templates.payment,
      customerName: customer.name,
      shopName,
      amount: latestPayment?.type === 'payment' ? latestPayment.amount : customer.balance,
      balance: customer.balance,
    })
  }

  // Guard against templates that render empty (e.g. custom template without vars).
  if (!message.trim()) message = fillTemplate(templates.reminder, { name: customer.name, balance: String(customer.balance), shop: shopName })

  if (!customer.phone) return { result: { error: 'no_phone' } }

  return {
    result: { drafted: true, kind: 'whatsapp', customer: customerSummary(customer), awaiting: 'shopkeeper_confirmation' },
    draft: {
      kind: 'whatsapp',
      customerId: customer.id,
      customerName: customer.name,
      nickname: customer.nickname,
      phone: customer.phone,
      messageKind: kind,
      message,
    },
  }
}

/* -------------------------------------------------------------------------- */
/* dispatcher                                                                 */
/* -------------------------------------------------------------------------- */

export async function executeTool(
  name: string,
  args: Record<string, unknown>,
  context: AgentContext,
): Promise<ToolOutcome> {
  switch (name) {
    case 'find_customer': {
      const matches = findCustomer(context, asString(args.query))
      return { result: { count: matches.length, matches } }
    }

    case 'find_product': {
      const ranked = rankMatches(
        asString(args.query),
        context.products.filter((product) => !product.deleted),
        (product) => [
          product.name,
          ...product.aliases,
          normalizeText(product.name),
          ...product.aliases.map((alias) => normalizeText(alias)),
        ],
        0.55,
      )
      const matches = ranked.slice(0, 5).map(({ item, score }) => ({
        ...productSnapshot(item),
        confidence: round2(score),
      }))
      return { result: { count: matches.length, matches } }
    }

    case 'get_balance': {
      const customer = findCustomerById(context, asString(args.customerId))
      if (!customer) return { result: { error: 'customer_not_found' } }
      return {
        result: {
          ...customerSummary(customer),
          isAdvance: customer.balance < 0,
          lastPaymentDaysAgo: daysSince(customer.lastPaymentAt),
        },
      }
    }

    case 'get_customer_history': {
      const limit = Math.min(Math.max(asNumber(args.limit) ?? 10, 1), 30)
      return { result: await customerHistory(context, asString(args.customerId), limit) }
    }

    case 'get_report':
      return { result: await report(context, asString(args.period) || 'today') }

    case 'list_overdue_customers':
      return { result: overdueCustomers(context) }

    case 'get_low_stock':
      return { result: lowStock(context) }

    case 'draft_credit':
      return buildCredit(context, args)

    case 'draft_payment':
      return buildPayment(context, args)

    case 'draft_add_customer':
      return buildNewCustomer(context, args)

    case 'draft_add_product':
      return buildNewProduct(context, args)

    case 'draft_update_product':
      return buildUpdateProduct(context, args)

    case 'draft_whatsapp_message':
      return buildWhatsApp(context, args)

    case 'navigate': {
      const screen = asString(args.screen) as NavigationRequest['screen']
      const allowed = ['home', 'customers', 'customer_detail', 'products', 'reports', 'settings']
      if (!allowed.includes(screen)) return { result: { error: 'unknown_screen' } }
      const customerId = asString(args.customerId)
      return {
        result: { ok: true, screen },
        navigation: { screen, customerId: customerId || undefined },
      }
    }

    case 'ask_clarification': {
      const question = asString(args.question)
      const options = Array.isArray(args.options)
        ? args.options.map((option) => asString(option)).filter(Boolean)
        : []
      if (!question) return { result: { error: 'missing_question' } }
      return { result: { ok: true, shown: true }, clarification: { question, options } }
    }

    default:
      return { result: { error: 'unknown_tool', tool: name } }
  }
}
