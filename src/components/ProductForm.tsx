import { useState, type FormEvent } from 'react'
import { useI18n } from '../hooks/useI18n'
import { parseNumber } from '../utils/currency'
import { UNIT_LABEL_KEYS, UNITS } from '../utils/units'
import type { TKey } from '../i18n'
import type { Product, Unit } from '../types'
import type { ProductInput } from '../services/products'

interface InitialProductValues {
  name?: string
  aliases?: string[]
  price?: number
  unit?: Unit
  stock?: number
  lowStockAt?: number
}

interface Props {
  initial?: Product | null
  /** Pre-fill for voice drafts of new products. */
  initialValues?: InitialProductValues
  onSubmit: (input: ProductInput) => Promise<void>
  onCancel: () => void
  onDelete?: () => Promise<void>
  busy?: boolean
}

/** Product form: name, aliases, price, unit, stock and low-stock threshold. */
export default function ProductForm({
  initial,
  initialValues,
  onSubmit,
  onCancel,
  onDelete,
  busy,
}: Props) {
  const { t } = useI18n()
  const start = initial ?? null
  const fallback = initialValues
  const [name, setName] = useState(start?.name ?? fallback?.name ?? '')
  const [aliases, setAliases] = useState((start?.aliases ?? fallback?.aliases ?? []).join(', '))
  const [price, setPrice] = useState(
    start ? String(start.price) : fallback?.price !== undefined ? String(fallback.price) : '',
  )
  const [unit, setUnit] = useState<Unit>(start?.unit ?? fallback?.unit ?? 'kg')
  const [stock, setStock] = useState(
    start ? String(start.stock) : fallback?.stock !== undefined ? String(fallback.stock) : '0',
  )
  const [lowStockAt, setLowStockAt] = useState(
    start ? String(start.lowStockAt) : fallback?.lowStockAt !== undefined ? String(fallback.lowStockAt) : '5',
  )
  const [error, setError] = useState<TKey | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) {
      setError('requiredField')
      return
    }
    const parsedPrice = parseNumber(price)
    const parsedStock = parseNumber(stock)
    const parsedLow = parseNumber(lowStockAt)
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('price')
      return
    }
    if (!Number.isFinite(parsedStock) || !Number.isFinite(parsedLow)) {
      setError('saveFailed')
      return
    }

    setError(null)
    try {
      await onSubmit({
        name: name.trim(),
        aliases: aliases
          .split(',')
          .map((alias) => alias.trim())
          .filter(Boolean),
        price: parsedPrice,
        unit,
        stock: parsedStock,
        lowStockAt: Math.max(0, parsedLow),
      })
    } catch {
      setError('saveFailed')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div>
        <label htmlFor="product-name" className="field-label">
          {t('name')}
        </label>
        <input
          id="product-name"
          className="input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="چینی"
        />
      </div>

      <div>
        <label htmlFor="product-aliases" className="field-label">
          {t('aliases')} <span className="font-normal text-slate-400">({t('optional')})</span>
        </label>
        <input
          id="product-aliases"
          className="input"
          dir="ltr"
          value={aliases}
          onChange={(event) => setAliases(event.target.value)}
          placeholder="cheeni, chini, sugar"
          aria-describedby="aliases-help"
        />
        <p id="aliases-help" className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {t('aliasesHelp')}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="product-price" className="field-label">
            {t('price')}
          </label>
          <input
            id="product-price"
            className="input nums"
            inputMode="decimal"
            dir="ltr"
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            placeholder="160"
          />
        </div>
        <div>
          <label htmlFor="product-unit" className="field-label">
            {t('unit')}
          </label>
          <select
            id="product-unit"
            className="input"
            value={unit}
            onChange={(event) => setUnit(event.target.value as Unit)}
          >
            {UNITS.map((option) => (
              <option key={option} value={option}>
                {t(UNIT_LABEL_KEYS[option])}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="product-stock" className="field-label">
            {t('stock')}
          </label>
          <input
            id="product-stock"
            className="input nums"
            inputMode="decimal"
            dir="ltr"
            value={stock}
            onChange={(event) => setStock(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="product-low" className="field-label">
            {t('lowStockAt')}
          </label>
          <input
            id="product-low"
            className="input nums"
            inputMode="decimal"
            dir="ltr"
            value={lowStockAt}
            onChange={(event) => setLowStockAt(event.target.value)}
          />
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300">
          {error === 'price' ? `${t('price')}: ${t('amountRequired')}` : t(error)}
        </p>
      )}

      <div className="flex gap-2">
        <button type="submit" className="btn-primary flex-1" disabled={busy}>
          {busy ? t('saving') : t('save')}
        </button>
        <button type="button" onClick={onCancel} className="btn-secondary flex-1" disabled={busy}>
          {t('cancel')}
        </button>
      </div>

      {onDelete && (
        <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-[44px] text-sm font-semibold text-red-600 dark:text-red-400"
            >
              {t('deleteProduct')}
            </button>
          ) : (
            <div className="space-y-2 rounded-xl bg-red-50 p-3 dark:bg-red-500/10">
              <p className="text-sm font-semibold text-red-700 dark:text-red-300">
                {t('deleteProductWarning')}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-danger flex-1"
                  disabled={busy}
                  onClick={() => void onDelete()}
                >
                  {t('delete')}
                </button>
                <button
                  type="button"
                  className="btn-secondary flex-1"
                  onClick={() => setConfirmDelete(false)}
                >
                  {t('cancel')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </form>
  )
}
