import { useEffect, useMemo, useState } from 'react'
import CustomerCard from '../components/CustomerCard'
import CustomerForm from '../components/CustomerForm'
import EmptyState from '../components/EmptyState'
import Pagination from '../components/Pagination'
import Sheet from '../components/Sheet'
import { useI18n } from '../hooks/useI18n'
import { addCustomer, subscribeCustomers, type CustomerInput } from '../services/customers'
import { useAppStore } from '../store/useAppStore'
import { showToast } from '../store/useToastStore'
import { isReminderDue, toDate } from '../utils/dates'
import { scoreAgainst } from '../utils/fuzzyMatch'
import type { Customer } from '../types'

type SortMode = 'balance' | 'name' | 'recent'

/** Long lists are paged so a busy shop never scrolls through hundreds of rows. */
const PAGE_SIZE = 25

export default function Customers() {
  const { t } = useI18n()
  const user = useAppStore((s) => s.user)
  const shop = useAppStore((s) => s.shop)
  const uid = user?.uid ?? ''
  const reminderDays = shop?.reminderDays ?? 15

  const [customers, setCustomers] = useState<Customer[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState<SortMode>('balance')
  const [overdueOnly, setOverdueOnly] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!uid) return
    setFailed(false)
    return subscribeCustomers(
      uid,
      (list) => setCustomers(list),
      () => {
        setFailed(true)
        setCustomers([])
      },
    )
  }, [uid, reloadKey])

  const visible = useMemo(() => {
    const list = customers ?? []
    const trimmed = search.trim()
    const filtered = list.filter((customer) => {
      if (overdueOnly) {
        const overdue = isReminderDue(
          customer.lastPaymentAt,
          customer.createdAt,
          reminderDays,
          customer.balance,
        )
        if (!overdue) return false
      }
      if (!trimmed) return true
      const haystack = `${customer.name} ${customer.nickname} ${customer.phone}`
      return (
        haystack.toLowerCase().includes(trimmed.toLowerCase()) ||
        scoreAgainst(trimmed, [customer.name, customer.nickname, customer.phone]) >= 0.6
      )
    })

    return [...filtered].sort((a, b) => {
      if (sort === 'balance') return b.balance - a.balance
      if (sort === 'name') return a.name.localeCompare(b.name, 'ur')
      const aTime = toDate(a.lastActivityAt)?.getTime() ?? 0
      const bTime = toDate(b.lastActivityAt)?.getTime() ?? 0
      return bTime - aTime
    })
  }, [customers, search, sort, overdueOnly, reminderDays])

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount - 1)
  const paged = visible.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)

  async function handleAdd(input: CustomerInput) {
    if (!uid) return
    setBusy(true)
    try {
      await addCustomer(uid, input)
      setShowAdd(false)
      showToast(t('saved'))
    } finally {
      setBusy(false)
    }
  }

  const loading = customers === null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title">{t('navCustomers')}</h1>
        <button type="button" onClick={() => setShowAdd(true)} className="btn-primary px-4 text-sm">
          + {t('addCustomer')}
        </button>
      </div>

      <div>
        <label htmlFor="customer-search" className="sr-only">
          {t('searchCustomers')}
        </label>
        <input
          id="customer-search"
          type="search"
          className="input"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value)
            setPage(0)
          }}
          placeholder={t('searchCustomers')}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {t('sortBy')}
        </span>
        {(
          [
            ['balance', 'sortBalance'],
            ['name', 'sortName'],
            ['recent', 'sortRecent'],
          ] as const
        ).map(([value, key]) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setSort(value)
              setPage(0)
            }}
            aria-pressed={sort === value}
            className={`chip ${
              sort === value
                ? 'bg-primary-600 text-white'
                : 'bg-white text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
            }`}
          >
            {t(key)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setOverdueOnly((value) => !value)
            setPage(0)
          }}
          aria-pressed={overdueOnly}
          className={`chip ${
            overdueOnly
              ? 'bg-red-600 text-white'
              : 'bg-white text-red-600 ring-1 ring-red-200 dark:bg-slate-900 dark:text-red-400 dark:ring-red-500/30'
          }`}
        >
          {t('overdueOnly')}
        </button>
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
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="card h-[84px] animate-pulse bg-slate-200/60 dark:bg-slate-800" />
          ))}
        </div>
      )}

      {!loading && !failed && visible.length === 0 && (
        <EmptyState
          title={search || overdueOnly ? t('noSearchResults') : t('noCustomers')}
          text={search || overdueOnly ? undefined : t('noCustomersHint')}
          action={
            <button type="button" onClick={() => setShowAdd(true)} className="btn-primary w-full">
              + {t('addCustomer')}
            </button>
          }
        />
      )}

      {!loading && visible.length > 0 && (
        <ul className="space-y-3">
          {paged.map((customer) => (
            <li key={customer.id}>
              <CustomerCard customer={customer} reminderDays={reminderDays} />
            </li>
          ))}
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

      <Sheet open={showAdd} title={t('addCustomer')} onClose={() => setShowAdd(false)}>
        <CustomerForm
          onSubmit={handleAdd}
          onCancel={() => setShowAdd(false)}
          busy={busy}
        />
      </Sheet>
    </div>
  )
}
