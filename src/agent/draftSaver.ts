/**
 * Bridges a confirmed draft to the (transactional) services.
 * Only the Save button leads here — the agent itself never writes.
 */
import { addCustomer } from '../services/customers'
import { addProduct, updateProduct } from '../services/products'
import { saveCredit, savePayment, type TxItemInput } from '../services/transactions'
import type { Draft } from './types'

export interface SaveDraftOptions {
  items?: TxItemInput[]
  note?: string
  amount?: number
}

export interface SaveDraftResult {
  /** Present for credit/payment so the UI can offer Undo. */
  txId?: string
}

export async function saveDraft(
  uid: string,
  draft: Draft,
  options: SaveDraftOptions = {},
): Promise<SaveDraftResult> {
  switch (draft.kind) {
    case 'credit': {
      const items: TxItemInput[] =
        options.items ??
        draft.items.map((item) => ({
          productId: item.productId || undefined,
          name: item.name,
          qty: item.qty,
          unit: item.unit,
          price: item.price,
        }))
      const result = await saveCredit(uid, {
        customerId: draft.customerId,
        items,
        note: options.note ?? draft.note,
        source: 'voice',
      })
      return { txId: result.txId }
    }

    case 'payment': {
      const result = await savePayment(uid, {
        customerId: draft.customerId,
        amount: options.amount ?? draft.amount,
        note: options.note ?? draft.note,
        source: 'voice',
      })
      return { txId: result.txId }
    }

    case 'new_customer':
      await addCustomer(uid, {
        name: draft.name,
        nickname: draft.nickname,
        phone: draft.phone,
      })
      return {}

    case 'new_product':
      await addProduct(uid, {
        name: draft.name,
        aliases: draft.aliases,
        price: draft.price,
        unit: draft.unit,
        stock: draft.stock,
        lowStockAt: draft.lowStockAt,
      })
      return {}

    case 'update_product':
      await updateProduct(uid, draft.product.id, {
        name: draft.product.name,
        aliases: draft.product.aliases,
        price: draft.price ?? draft.product.price,
        stock: draft.stock ?? draft.product.stock,
        unit: draft.product.unit,
        lowStockAt: draft.product.lowStockAt,
      })
      return {}

    case 'whatsapp':
      // Nothing to persist: the shopkeeper opens WhatsApp from the card.
      return {}

    default:
      return {}
  }
}
