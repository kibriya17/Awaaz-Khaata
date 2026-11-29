/**
 * Function declarations handed to Gemini.
 *
 * READ tools are executed immediately.
 * DRAFT tools NEVER write to Firestore — they return a draft for the
 * confirmation card. The shopkeeper's Save button performs the write.
 */
import { Schema } from 'firebase/ai'
import type { FunctionDeclaration } from 'firebase/ai'

const draftItem = Schema.object({
  properties: {
    productId: Schema.string({
      description: 'Product document id from the product list. Omit if the item is not in inventory.',
    }),
    name: Schema.string({ description: 'Item name exactly as spoken, e.g. "cheeni".' }),
    qty: Schema.number({ description: 'Quantity in the given unit, e.g. 2 or 0.5.' }),
    unit: Schema.string({ description: 'One of: kg, litre, piece, packet, dozen.' }),
    price: Schema.number({
      description: 'Rate per unit in rupees. Required when the product is not in inventory.',
    }),
  },
  optionalProperties: ['productId', 'price'],
})

export const functionDeclarations: FunctionDeclaration[] = [
  {
    name: 'find_customer',
    description:
      'Find customers by name, nickname or phone digits. Tolerates Urdu script and Roman Urdu spelling variants. Returns 0, 1 or many matches.',
    parameters: Schema.object({
      properties: {
        query: Schema.string({ description: 'What the shopkeeper said, e.g. "aslam bhai" or "0300 123".' }),
      },
    }),
  },
  {
    name: 'find_product',
    description:
      'Find products by name or alias (cheeni, chini, sugar). Returns matches with price, unit and stock.',
    parameters: Schema.object({
      properties: {
        query: Schema.string({ description: 'Product name as spoken.' }),
      },
    }),
  },
  {
    name: 'get_balance',
    description: 'Current balance for one customer. Positive means the customer owes the shop.',
    parameters: Schema.object({
      properties: {
        customerId: Schema.string({ description: 'Customer document id from the customer list.' }),
      },
    }),
  },
  {
    name: 'get_customer_history',
    description: 'Recent transactions for one customer, newest first.',
    parameters: Schema.object({
      properties: {
        customerId: Schema.string({ description: 'Customer document id.' }),
        limit: Schema.number({ description: 'How many entries to return, default 10, max 30.' }),
      },
      optionalProperties: ['limit'],
    }),
  },
  {
    name: 'get_report',
    description: 'Credit given and payments received for today, this week or this month.',
    parameters: Schema.object({
      properties: {
        period: Schema.enumString({ enum: ['today', 'week', 'month'] }),
      },
    }),
  },
  {
    name: 'list_overdue_customers',
    description: 'Customers with an outstanding balance who have not paid within the reminder window.',
    parameters: Schema.object({ properties: {} }),
  },
  {
    name: 'get_low_stock',
    description: 'Products at or below their low-stock threshold.',
    parameters: Schema.object({ properties: {} }),
  },
  {
    name: 'draft_credit',
    description:
      'Prepare a CREDIT (udhaar) entry for confirmation. Never saves. Use product ids and prices from the inventory; ask for a price when the product has none.',
    parameters: Schema.object({
      properties: {
        customerId: Schema.string({ description: 'Exact customer document id. Never guess between matches.' }),
        items: Schema.array({ items: draftItem }),
        note: Schema.string({ description: 'Optional note in the shopkeeper\'s words.' }),
      },
      optionalProperties: ['note'],
    }),
  },
  {
    name: 'draft_payment',
    description: 'Prepare a PAYMENT (wasooli) entry for confirmation. Never saves.',
    parameters: Schema.object({
      properties: {
        customerId: Schema.string({ description: 'Exact customer document id.' }),
        amount: Schema.number({ description: 'Amount received in rupees.' }),
        note: Schema.string({ description: 'Optional note.' }),
      },
      optionalProperties: ['note'],
    }),
  },
  {
    name: 'draft_add_customer',
    description: 'Prepare a new customer for confirmation. Never saves.',
    parameters: Schema.object({
      properties: {
        name: Schema.string({ description: 'Customer name.' }),
        nickname: Schema.string({ description: 'Optional distinguishing nickname, e.g. "doodh wala".' }),
        phone: Schema.string({ description: 'Optional phone number as spoken, e.g. 0300 1234567.' }),
      },
      optionalProperties: ['nickname', 'phone'],
    }),
  },
  {
    name: 'draft_add_product',
    description: 'Prepare a new inventory product for confirmation. Never saves.',
    parameters: Schema.object({
      properties: {
        name: Schema.string({ description: 'Product name.' }),
        price: Schema.number({ description: 'Price per unit in rupees.' }),
        unit: Schema.string({ description: 'One of: kg, litre, piece, packet, dozen.' }),
        stock: Schema.number({ description: 'Opening stock, default 0.' }),
        aliases: Schema.array({ items: Schema.string() }),
      },
      optionalProperties: ['stock', 'aliases'],
    }),
  },
  {
    name: 'draft_update_product',
    description: 'Prepare a price or stock change for an existing product. Never saves.',
    parameters: Schema.object({
      properties: {
        productId: Schema.string({ description: 'Product document id.' }),
        price: Schema.number({ description: 'New price per unit.' }),
        stock: Schema.number({ description: 'New absolute stock quantity (or the added quantity computed by you).' }),
      },
      optionalProperties: ['price', 'stock'],
    }),
  },
  {
    name: 'draft_whatsapp_message',
    description:
      'Prepare a WhatsApp receipt, reminder or payment thank-you for a customer. The shopkeeper sends it manually.',
    parameters: Schema.object({
      properties: {
        customerId: Schema.string({ description: 'Customer document id.' }),
        kind: Schema.enumString({ enum: ['receipt', 'reminder', 'payment'] }),
      },
    }),
  },
  {
    name: 'navigate',
    description: 'Open a screen in the app.',
    parameters: Schema.object({
      properties: {
        screen: Schema.enumString({
          enum: ['home', 'customers', 'customer_detail', 'products', 'reports', 'settings'],
        }),
        customerId: Schema.string({ description: 'Required for customer_detail.' }),
      },
      optionalProperties: ['customerId'],
    }),
  },
  {
    name: 'ask_clarification',
    description:
      'Ask the shopkeeper a question with tappable answers (e.g. which Aslam, or the price of an unknown item).',
    parameters: Schema.object({
      properties: {
        question: Schema.string({ description: 'Short question in the shopkeeper\'s language.' }),
        options: Schema.array({ items: Schema.string() }),
      },
    }),
  },
]
