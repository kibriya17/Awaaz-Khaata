import { useState, type FormEvent } from 'react'
import { useI18n } from '../hooks/useI18n'
import { formatCurrency, parseNumber, round2 } from '../utils/currency'
import { UNIT_LABEL_KEYS, UNITS } from '../utils/units'
import type { TKey } from '../i18n'
import type { Product, Unit } from '../types'
import type { TxItemInput } from '../services/transactions'

interface LineState {
  key: string
  productId: string
  name: string
  qty: string
  unit: Unit
  price: string
}

interface Props {
  products: Product[]
  balance: number
  /** Pre-fill from a voice draft (the entry is not saved yet). */
  initialItems?: TxItemInput[]
  initialNote?: string
  onSubmit: (items: TxItemInput[], note: string) => Promise<void>
  onCancel: () => void
  busy?: boolean
}

let lineCounter = 0
function blankLine(): LineState {
  lineCounter += 1
  return { key: `line-${lineCounter}`, productId: '', name: '', qty: '1', unit: 'piece', price: '' }
}

/** Manual credit entry: any number of item lines, optional inventory link. */
function linesFromItems(items: TxItemInput[]): LineState[] {
  return items.map((item) => {
    lineCounter += 1
    return {
      key: `line-${lineCounter}`,
      productId: item.productId ?? '',
      name: item.name,
      qty: String(item.qty),
      unit: (UNITS as string[]).includes(item.unit) ? (item.unit as Unit) : 'piece',
      price: String(item.price),
    }
  })
}

export default function CreditForm({
  products,
  balance,
  initialItems,
  initialNote,
  onSubmit,
  onCancel,
  busy,
}: Props) {
  const { t } = useI18n()
  const [lines, setLines] = useState<LineState[]>(() =>
    initialItems?.length ? linesFromItems(initialItems) : [blankLine()],
  )
  const [note, setNote] = useState(initialNote ?? '')
  const [error, setError] = useState<TKey | null>(null)

  function updateLine(key: string, patch: Partial<LineState>) {
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)))
  }

  function pickProduct(key: string, productId: string) {
    const product = products.find((item) => item.id === productId)
    if (!product) {
      updateLine(key, { productId: '' })
      return
    }
    updateLine(key, {
      productId,
      name: product.name,
      unit: product.unit,
      price: String(product.price),
    })
  }

  function lineTotal(line: LineState): number {
    const qty = parseNumber(line.qty)
    const price = parseNumber(line.price)
    if (!Number.isFinite(qty) || !Number.isFinite(price)) return 0
    return round2(qty * price)
  }

  const total = round2(lines.reduce((sum, line) => sum + lineTotal(line), 0))
  const nextBalance = round2(balance + total)

  async function submit(event: FormEvent) {
    event.preventDefault()
    const items = lines
      .map((line) => {
        const qty = round2(parseNumber(line.qty))
        const price = round2(parseNumber(line.price))
        return {
          productId: line.productId || undefined,
          name: line.name.trim(),
          qty,
          unit: line.unit,
          price,
        }
      })
      .filter((item) => item.name.length > 0 && item.qty > 0 && Number.isFinite(item.qty))

    if (!items.length) {
      setError('itemRequired')
      return
    }
    if (items.some((item) => !Number.isFinite(item.price) || item.price < 0)) {
      setError('rateRequired')
      return
    }

    setError(null)
    try {
      await onSubmit(items, note.trim())
    } catch {
      setError('saveFailed')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {t('balance')}
        </p>
        <p className="nums text-xl font-bold">{formatCurrency(balance)}</p>
      </div>

      <div className="space-y-3">
        {lines.map((line, index) => {
          const product = products.find((item) => item.id === line.productId)
          const qty = parseNumber(line.qty)
          const overStock =
            Boolean(product) && Number.isFinite(qty) && qty > (product?.stock ?? 0)

          return (
            <div
              key={line.key}
              className="rounded-2xl border-2 border-slate-100 p-3 dark:border-slate-800"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-400">
                  {t('items')} {index + 1}
                </span>
                {lines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setLines((current) => current.filter((l) => l.key !== line.key))}
                    className="min-h-[36px] rounded-lg px-2 text-sm font-semibold text-red-600 dark:text-red-400"
                  >
                    {t('delete')}
                  </button>
                )}
              </div>

              <div className="space-y-2">
                <select
                  aria-label={t('selectProduct')}
                  className="input"
                  value={line.productId}
                  onChange={(event) => pickProduct(line.key, event.target.value)}
                >
                  <option value="">{t('selectProduct')}</option>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name} — {formatCurrency(product.price)}/{product.unit}
                    </option>
                  ))}
                </select>

                <input
                  aria-label={t('itemName')}
                  className="input"
                  value={line.name}
                  onChange={(event) =>
                    updateLine(line.key, { name: event.target.value, productId: '' })
                  }
                  placeholder={t('itemName')}
                />

                <div className="grid grid-cols-2 gap-2">
                  <input
                    aria-label={t('qty')}
                    className="input nums"
                    inputMode="decimal"
                    dir="ltr"
                    value={line.qty}
                    onChange={(event) => updateLine(line.key, { qty: event.target.value })}
                    placeholder={t('qty')}
                  />
                  <select
                    aria-label={t('unit')}
                    className="input"
                    value={line.unit}
                    onChange={(event) =>
                      updateLine(line.key, { unit: event.target.value as Unit })
                    }
                  >
                    {UNITS.map((unit) => (
                      <option key={unit} value={unit}>
                        {t(UNIT_LABEL_KEYS[unit])}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <input
                    aria-label={t('rate')}
                    className="input nums"
                    inputMode="decimal"
                    dir="ltr"
                    value={line.price}
                    onChange={(event) => updateLine(line.key, { price: event.target.value })}
                    placeholder={t('rate')}
                  />
                  <div className="flex min-h-[48px] items-center justify-end rounded-2xl bg-slate-50 px-3 dark:bg-slate-800/60">
                    <span className="nums text-sm font-bold">{formatCurrency(lineTotal(line))}</span>
                  </div>
                </div>
              </div>

              {overStock && (
                <p className="mt-2 text-xs font-semibold text-amber-700 dark:text-amber-400">
                  {t('stockWarning')} ({t('stock')}: {product?.stock} {product?.unit})
                </p>
              )}
            </div>
          )
        })}
      </div>

      <button
        type="button"
        onClick={() => setLines((current) => [...current, blankLine()])}
        className="btn-outline w-full"
      >
        + {t('addItem')}
      </button>

      <div>
        <label htmlFor="credit-note" className="field-label">
          {t('note')} <span className="font-normal text-slate-400">({t('optional')})</span>
        </label>
        <input
          id="credit-note"
          className="input"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>

      <div className="space-y-1 rounded-2xl bg-primary-50 p-3 dark:bg-primary-900/20">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-primary-900 dark:text-primary-200">
            {t('total')}
          </span>
          <span className="nums text-lg font-bold text-primary-900 dark:text-primary-100">
            {formatCurrency(total)}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="text-primary-800 dark:text-primary-300">{t('newBalance')}</span>
          <span className="nums font-semibold text-primary-800 dark:text-primary-300">
            {formatCurrency(nextBalance)}
          </span>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300">
          {t(error)}
        </p>
      )}

      <div className="flex gap-2">
        <button type="submit" className="btn-primary flex-1" disabled={busy}>
          {busy ? t('saving') : t('saveEntry')}
        </button>
        <button type="button" onClick={onCancel} className="btn-secondary flex-1" disabled={busy}>
          {t('cancel')}
        </button>
      </div>
    </form>
  )
}
