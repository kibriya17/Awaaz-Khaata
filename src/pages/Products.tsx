import { useEffect, useMemo, useState } from 'react'
import EmptyState from '../components/EmptyState'
import Pagination from '../components/Pagination'
import ProductForm from '../components/ProductForm'
import Sheet from '../components/Sheet'
import { useI18n } from '../hooks/useI18n'
import {
  addProduct,
  softDeleteProduct,
  subscribeProducts,
  updateProduct,
  type ProductInput,
} from '../services/products'
import { useAppStore } from '../store/useAppStore'
import { showToast } from '../store/useToastStore'
import { formatCurrency } from '../utils/currency'
import { scoreAgainst } from '../utils/fuzzyMatch'
import { UNIT_LABEL_KEYS } from '../utils/units'
import type { Product } from '../types'

/** Long lists are paged so a busy shop never scrolls through hundreds of rows. */
const PAGE_SIZE = 25

export default function Products() {
  const { t } = useI18n()
  const user = useAppStore((s) => s.user)
  const uid = user?.uid ?? ''

  const [products, setProducts] = useState<Product[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState<Product | 'new' | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!uid) return
    setFailed(false)
    return subscribeProducts(
      uid,
      (list) => setProducts(list),
      () => {
        setFailed(true)
        setProducts([])
      },
    )
  }, [uid, reloadKey])

  const visible = useMemo(() => {
    const list = products ?? []
    const trimmed = search.trim()
    const filtered = trimmed
      ? list.filter(
          (product) =>
            `${product.name} ${product.aliases.join(' ')}`
              .toLowerCase()
              .includes(trimmed.toLowerCase()) ||
            scoreAgainst(trimmed, [product.name, ...product.aliases]) >= 0.6,
        )
      : list
    return [...filtered].sort((a, b) => a.name.localeCompare(b.name, 'ur'))
  }, [products, search])

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const paged = visible.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)

  async function save(input: ProductInput) {
    if (!uid || !editing) return
    setBusy(true)
    try {
      if (editing === 'new') await addProduct(uid, input)
      else await updateProduct(uid, editing.id, input)
      setEditing(null)
      showToast(t('saved'))
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!uid || !editing || editing === 'new') return
    setBusy(true)
    try {
      await softDeleteProduct(uid, editing.id)
      setEditing(null)
      showToast(t('productDeleted'))
    } finally {
      setBusy(false)
    }
  }

  const loading = products === null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">{t('navProducts')}</h1>
        <button type="button" onClick={() => setEditing('new')} className="btn-primary px-4 text-sm">
          + {t('addProduct')}
        </button>
      </div>

      <div>
        <label htmlFor="product-search" className="sr-only">
          {t('searchProducts')}
        </label>
        <input
          id="product-search"
          type="search"
          className="input"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setPage(0)
          }}
          placeholder={t('searchProducts')}
        />
      </div>

      {failed && (
        <div className="card text-center">
          <p className="mb-3 text-sm font-semibold text-red-600 dark:text-red-400">{t('loadFailed')}</p>
          <button type="button" onClick={() => setReloadKey((key) => key + 1)} className="btn-outline">
            {t('retry')}
          </button>
        </div>
      )}

      {loading && !failed && (
        <div className="space-y-3" aria-hidden="true">
          {[0, 1, 2].map((item) => (
            <div key={item} className="card h-[76px] animate-pulse bg-slate-200/60 dark:bg-slate-800" />
          ))}
        </div>
      )}

      {!loading && !failed && visible.length === 0 && (
        <EmptyState
          title={search ? t('noSearchResults') : t('noProducts')}
          text={search ? undefined : t('noProductsHint')}
          icon={<span className="text-2xl">📦</span>}
          action={
            <button type="button" onClick={() => setEditing('new')} className="btn-primary w-full">
              + {t('addProduct')}
            </button>
          }
        />
      )}

      {visible.length > 0 && (
        <ul className="space-y-3">
          {paged.map((product) => {
            const out = product.stock <= 0
            const low = !out && product.stock <= product.lowStockAt
            return (
              <li key={product.id}>
                <button
                  type="button"
                  onClick={() => setEditing(product)}
                  className="card flex w-full items-center gap-3 text-start transition active:scale-[0.99]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{product.name}</p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {formatCurrency(product.price)} / {t(UNIT_LABEL_KEYS[product.unit])}
                      {product.aliases.length > 0 && ` · ${product.aliases.join('، ')}`}
                    </p>
                  </div>
                  <div className="text-end">
                    <p className="nums text-sm font-bold">
                      {product.stock} {t(UNIT_LABEL_KEYS[product.unit])}
                    </p>
                    {out ? (
                      <span className="text-[11px] font-bold text-red-600 dark:text-red-400">
                        {t('outOfStock')}
                      </span>
                    ) : low ? (
                      <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400">
                        {t('lowStock')}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">{t('stock')}</span>
                    )}
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {!loading && !failed && (
        <Pagination
          page={currentPage}
          pageCount={pageCount}
          total={visible.length}
          pageSize={PAGE_SIZE}
          onChange={setPage}
        />
      )}

      <Sheet
        open={editing !== null}
        title={editing === 'new' ? t('addProduct') : t('editProduct')}
        onClose={() => setEditing(null)}
      >
        {editing !== null && (
          <ProductForm
            key={editing === 'new' ? 'new' : editing.id}
            initial={editing === 'new' ? null : editing}
            onSubmit={save}
            onCancel={() => setEditing(null)}
            onDelete={editing === 'new' ? undefined : remove}
            busy={busy}
          />
        )}
      </Sheet>
    </div>
  )
}
