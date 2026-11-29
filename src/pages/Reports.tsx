import { useEffect, useMemo, useState } from 'react'
import { format, startOfDay, subDays } from 'date-fns'
import EmptyState from '../components/EmptyState'
import StatCard from '../components/StatCard'
import { useI18n } from '../hooks/useI18n'
import { subscribeCustomers } from '../services/customers'
import { subscribeTransactionsSince } from '../services/transactions'
import {
  bestSellers,
  inPeriod,
  summarize,
  topDebtors,
  transactionsToCsvRows,
  type ReportPeriod,
} from '../services/reports'
import { useAppStore } from '../store/useAppStore'
import { formatCurrency } from '../utils/currency'
import { downloadCsv, toCsv } from '../utils/csv'
import type { Customer, Transaction } from '../types'

const PERIODS: { value: ReportPeriod; labelKey: 'periodToday' | 'periodWeek' | 'periodMonth' }[] = [
  { value: 'today', labelKey: 'periodToday' },
  { value: 'week', labelKey: 'periodWeek' },
  { value: 'month', labelKey: 'periodMonth' },
]

export default function Reports() {
  const { t } = useI18n()
  const user = useAppStore((s) => s.user)
  const uid = user?.uid ?? ''

  const [period, setPeriod] = useState<ReportPeriod>('today')
  const [transactions, setTransactions] = useState<Transaction[] | null>(null)
  const [customers, setCustomers] = useState<Customer[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [exported, setExported] = useState(false)

  useEffect(() => {
    if (!uid) return
    setFailed(false)
    const offCustomers = subscribeCustomers(
      uid,
      setCustomers,
      () => {
        setFailed(true)
        setCustomers([])
      },
    )
    const offTransactions = subscribeTransactionsSince(
      uid,
      startOfDay(subDays(new Date(), 29)),
      setTransactions,
      () => {
        setFailed(true)
        setTransactions([])
      },
    )
    return () => {
      offCustomers()
      offTransactions()
    }
  }, [uid, reloadKey])

  const filtered = useMemo(
    () => (transactions ? inPeriod(transactions.filter((tx) => !tx.deleted), period) : []),
    [transactions, period],
  )
  const totals = useMemo(() => summarize(filtered), [filtered])
  const sellers = useMemo(() => bestSellers(filtered, 5), [filtered])
  const debtors = useMemo(() => topDebtors(customers ?? [], 5), [customers])

  function exportCsv() {
    const header = ['Date', 'Type', 'Customer', 'Items', 'Amount (PKR)', 'Note', 'Status']
    const rows = [header, ...transactionsToCsvRows(filtered)]
    const filename = `dukaan-${period}-${format(new Date(), 'yyyy-MM-dd')}.csv`
    downloadCsv(filename, toCsv(rows))
    setExported(true)
  }

  const loading = transactions === null || customers === null

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t('navReports')}</h1>

      <div className="grid grid-cols-3 gap-2" role="group" aria-label={t('navReports')}>
        {PERIODS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => {
              setPeriod(item.value)
              setExported(false)
            }}
            aria-pressed={period === item.value}
            className={`btn text-sm ${
              period === item.value
                ? 'bg-primary-600 text-white'
                : 'bg-white text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700'
            }`}
          >
            {t(item.labelKey)}
          </button>
        ))}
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
          <div className="card h-24 animate-pulse bg-slate-200/60 dark:bg-slate-800" />
          <div className="card h-40 animate-pulse bg-slate-200/60 dark:bg-slate-800" />
        </div>
      )}

      {!loading && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatCard label={t('creditGiven')} value={formatCurrency(totals.credit)} tone="credit" />
            <StatCard label={t('collected')} value={formatCurrency(totals.payments)} tone="payment" />
          </div>
          <div className="card flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t('netChange')}
              </p>
              <p
                className={`nums text-xl font-extrabold ${
                  totals.net > 0
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-primary-700 dark:text-primary-400'
                }`}
              >
                {formatCurrency(totals.net)}
              </p>
            </div>
            <div className="text-end">
              <p className="text-xs text-slate-500 dark:text-slate-400">{t('entries')}</p>
              <p className="nums text-lg font-bold">{totals.entries}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={exportCsv}
            disabled={filtered.length === 0}
            className="btn-primary w-full disabled:opacity-50"
          >
            ⬇ {t('exportCsv')}
          </button>
          {exported && (
            <p className="text-center text-xs font-semibold text-primary-700 dark:text-primary-400">
              ✓ CSV
            </p>
          )}
          {filtered.length === 0 && (
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">{t('exportEmpty')}</p>
          )}

          <section aria-labelledby="sellers-title" className="space-y-2">
            <h2 id="sellers-title" className="text-lg font-bold">
              {t('bestSellers')}
            </h2>
            {sellers.length === 0 ? (
              <EmptyState title={t('exportEmpty')} />
            ) : (
              <ul className="card divide-y divide-slate-100 p-0 dark:divide-slate-800">
                {sellers.map((row) => (
                  <li key={`${row.name}-${row.unit}`} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{row.name}</p>
                      <p className="nums text-xs text-slate-500 dark:text-slate-400">
                        {row.qty} {row.unit}
                      </p>
                    </div>
                    <p className="nums text-sm font-bold">{formatCurrency(row.revenue)}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="debtors-title" className="space-y-2">
            <h2 id="debtors-title" className="text-lg font-bold">
              {t('topDebtors')}
            </h2>
            {debtors.length === 0 ? (
              <EmptyState title={t('noCustomers')} />
            ) : (
              <ul className="card divide-y divide-slate-100 p-0 dark:divide-slate-800">
                {debtors.map((customer) => (
                  <li key={customer.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{customer.name}</p>
                      {customer.nickname && (
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {customer.nickname}
                        </p>
                      )}
                    </div>
                    <p className="nums text-sm font-bold text-red-600 dark:text-red-400">
                      {formatCurrency(customer.balance)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
