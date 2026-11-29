/**
 * WhatsApp helpers. The app NEVER sends messages: it only builds a wa.me link
 * with the text pre-filled, and the shopkeeper presses Send inside WhatsApp.
 */
import { formatCurrency } from '../utils/currency'
import { whatsappNumber } from '../utils/phone'

export type TemplateVars = Record<string, string>

/** Replaces {name}, {amount}, {balance}, {shop}, {items}; unknown placeholders become ''. */
export function fillTemplate(template: string, vars: TemplateVars): string {
  return template.replace(/\{(\w+)\}/g, (_match, key: string) => vars[key] ?? '')
}

/** `https://wa.me/923001234567?text=...` — no `+`, URL-encoded body. */
export function buildWhatsAppLink(phone: string, message: string): string {
  return `https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(message)}`
}

export interface ReceiptVars {
  template: string
  customerName: string
  shopName: string
  items: { name: string; qty: number; unit: string; total: number }[]
  amount: number
  balance: number
}

function itemsToText(items: ReceiptVars['items']): string {
  if (!items.length) return ''
  return items
    .map((item) => `• ${item.qty} ${item.unit} ${item.name} — ${formatCurrency(item.total)}`)
    .join('\n')
}

export function buildReceiptMessage(vars: ReceiptVars): string {
  return fillTemplate(vars.template, {
    name: vars.customerName,
    shop: vars.shopName,
    items: itemsToText(vars.items),
    amount: formatCurrency(vars.amount).replace('Rs ', ''),
    balance: formatCurrency(vars.balance).replace('Rs ', ''),
  })
}

export interface ReminderVars {
  template: string
  customerName: string
  shopName: string
  balance: number
}

export function buildReminderMessage(vars: ReminderVars): string {
  return fillTemplate(vars.template, {
    name: vars.customerName,
    shop: vars.shopName,
    balance: formatCurrency(vars.balance).replace('Rs ', ''),
    amount: formatCurrency(vars.balance).replace('Rs ', ''),
  })
}

export interface PaymentMessageVars {
  template: string
  customerName: string
  shopName: string
  amount: number
  balance: number
}

export function buildPaymentMessage(vars: PaymentMessageVars): string {
  return fillTemplate(vars.template, {
    name: vars.customerName,
    shop: vars.shopName,
    amount: formatCurrency(vars.amount).replace('Rs ', ''),
    balance: formatCurrency(vars.balance).replace('Rs ', ''),
  })
}
