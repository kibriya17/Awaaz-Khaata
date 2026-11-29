import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { startOfDay, subDays } from 'date-fns'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import CustomerCard from '../components/CustomerCard'
import EmptyState from '../components/EmptyState'
import StatCard from '../components/StatCard'
import TransactionItem from '../components/TransactionItem'
import { useI18n } from '../hooks/useI18n'
import { subscribeCustomers } from '../services/customers'
import { subscribeProducts } from '../services/products'
import { subscribeTransactionsSince } from '../services/transactions'
import { dailySeries, summarize, todayTotals, topDebtors } from '../services/reports'
import { useAppStore } from '../store/useAppStore'
import { formatCompact, formatCurrency } from '../utils/currency'
import { daysSince, formatDate, isReminderDue } from '../utils/dates'
import { UNIT_LABEL_KEYS } from '../utils/units'
import type { Customer, Product, Transaction } from '../types'

export default function Home() {
  const { t } = useI18n()
  const user = useAppStore((s) => s.user)
  const shop = useAppStore((s) => s.shop)
  const uid = user?.uid ?? ''
  const reminderDays = shop?.reminderDays ?? 15

  const [customers, setCustomers] = useState<Customer[] | null>(null)
  const [products, setProducts] = useState<Product[] | null>(null)
  const [transactions, setTransactions] = useState<Transaction[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [failDetail, setFailDetail] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    if (!uid) return
    setFailed(false)
    setFailDetail('')
    const onError = (error: Error) => {
      setFailed(true)
      setFailDetail(error?.message ?? String(error))
    }
    const since = startOfDay(subDays(new Date(), 29))
    const offCustomers = subscribeCustomers(
      uid,
      setCustomers,
      onError,
    )
    const offProducts = subscribeProducts(
      uid,
      setProducts,
      onError,
    )
    const offTransactions = subscribeTransactionsSince(
      uid,
      since,
      setTransactions,
      onError,
    )
    return () => {
      offCustomers()
      offProducts()
      offTransactions()
    }
  }, [uid, reloadKey])

  const data = useMemo(() => {
    const list = transactions ?? []
    const people = customers ?? []
    return {
      outstanding: people.reduce((sum, customer) => sum + Math.max(customer.balance, 0), 0),
      today: todayTotals(list),
      month: summarize(list),
      series: dailySeries(list, 30),
      top: topDebtors(people, 5),
      reminders: people
        .filter(
          (customer) =>
            customer.balance > 0 &&
            isReminderDue(customer.lastPaymentAt, customer.createdAt, reminderDays, customer.balance),
        )
        .sort((a, b) => b.balance - a.balance),
      recent: (transactions ?? []).filter((tx) => !tx.deleted).slice(0, 10),
      lowStock: (products ?? [])
        .filter((product) => product.stock <= product.lowStockAt)
        .sort((a, b) => a.stock - b.stock),

    }
  }, [customers, products, transactions, reminderDays])

  const loading = customers === null || products === null || transactions === null

  if (loading && !failed) {
    return (
      <div className="space-y-4" aria-hidden="true">
        <div className="card h-24 animate-pulse bg-slate-200/60 dark:bg-slate-800" />
        <div className="grid grid-cols-2 gap-3">
          <div className="card h-24 animate-pulse bg-slate-200/60 dark:bg-slate-800" />
          <div className="card h-24 animate-pulse bg-slate-200/60 dark:bg-slate-800" />
        </div>
        <div className="card h-56 animate-pulse bg-slate-200/60 dark:bg-slate-800" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <header className="px-1">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {t('greeting')}
          {shop?.ownerName ? `، ${shop.ownerName}` : ''}
        </p>
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">
          {shop?.name || t('appName')}
        </h1>
        <p className="nums mt-0.5 text-xs text-slate-400 dark:text-slate-500">
          {formatDate(new Date())}
        </p>
      </header>

      {failed && (
        <div className="card text-center">
          <p className="mb-3 text-sm font-semibold text-red-600 dark:text-red-400">{t('loadFailed')}</p>
          {failDetail && (
            <p className="mb-3 break-words font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {failDetail}
            </p>
          )}
          <button type="button" onClick={() => setReloadKey((key) => key + 1)} className="btn-outline">
            {t('retry')}
          </button>
        </div>
      )}

      <section
        className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary-600 via-primary-700 to-emerald-900 p-5 text-white shadow-lift ring-1 ring-primary-500/30"
        aria-label={t('totalOutstanding')}
      >
        <span
          className="pointer-events-none absolute -end-10 -top-12 h-36 w-36 rounded-full bg-white/10 blur-xl"
          aria-hidden="true"
        />
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-100/90">
          {t('totalOutstanding')}
        </p>
        <p className="nums mt-1.5 text-[38px] font-extrabold leading-none tracking-tight">
          {formatCurrency(data.outstanding)}
        </p>
        <p className="mt-1.5 text-xs text-primary-100/80">{t('outstandingHint')}</p>
        <div className="mt-4 flex gap-2">
          <Link
            to="/customers"
            className="flex min-h-[40px] items-center rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-white/25"
          >
            {t('navCustomers')}
          </Link>
          <Link
            to="/reminders"
            className="flex min-h-[40px] items-center rounded-xl bg-white/15 px-3 py-2 text-xs font-bold text-white ring-1 ring-white/20 backdrop-blur-sm transition hover:bg-white/25"
          >
            {t('remindersDue')} · {data.reminders.length}
          </Link>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <StatCard
          label={t('todaysCredit')}
          value={formatCurrency(data.today.credit)}
          tone="credit"
        />
        <StatCard
          label={t('todaysPayments')}
          value={formatCurrency(data.today.payments)}
          tone="payment"
        />
      </div>

      <section className="card" aria-labelledby="chart-title">
        <div className="mb-2 flex items-center justify-between">
          <h2 id="chart-title" className="text-sm font-bold">
            {t('last30')}
          </h2>
          <div className="flex items-center gap-3 text-[11px] font-semibold">
            <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400">
              <span className="h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
              {t('credit')}
            </span>
            <span className="flex items-center gap-1 text-primary-700 dark:text-primary-400">
              <span className="h-2 w-2 rounded-full bg-primary-500" aria-hidden="true" />
              {t('payment')}
            </span>
          </div>
        </div>
        <div className="h-56 w-full" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data.series} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
              <XAxis dataKey="label" tick={{ fontSize: 10 }} interval={5} tickMargin={6} />
              <YAxis tick={{ fontSize: 10 }} tickFormatter={(value: number) => formatCompact(value)} />
              <Tooltip
                formatter={(value) => formatCurrency(Number(value))}
                labelStyle={{ fontSize: 12 }}
                contentStyle={{ fontSize: 12, borderRadius: 12 }}
              />
              <Line
                type="monotone"
                dataKey="credit"
                name={t('credit')}
                stroke="#f59e0b"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="payment"
                name={t('payment')}
                stroke="#16a34a"
                strokeWidth={2}
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section aria-labelledby="reminders-title" className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 id="reminders-title" className="text-lg font-bold">
            {t('remindersDue')}
          </h2>
          <Link to="/reminders" className="text-sm font-semibold text-primary-700 dark:text-primary-400">
            {t('viewAll')}
          </Link>
        </div>

        {data.reminders.length === 0 ? (
          <div className="card text-sm text-slate-500 dark:text-slate-400">{t('noReminders')}</div>
        ) : (
          <ul className="space-y-2">
            {data.reminders.slice(0, 3).map((customer) => (
              <li key={customer.id}>
                <Link
                  to={`/customers/${customer.id}`}
                  className="card flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{customer.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {daysSince(customer.lastPaymentAt ?? customer.createdAt)} {t('daysUnit')} ·{' '}
                      {t('daysNoPayment')}
                    </p>
                  </div>
                  <p className="nums font-bold text-red-600 dark:text-red-400">
                    {formatCurrency(customer.balance)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {data.lowStock.length > 0 && (
        <section aria-labelledby="stock-title" className="space-y-2">
          <h2 id="stock-title" className="text-lg font-bold">
            {t('lowStockAlerts')}
          </h2>
          <ul className="space-y-2">
            {data.lowStock.slice(0, 4).map((product) => (
              <li key={product.id} className="card flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{product.name}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('lowStockAt')}: {product.lowStockAt} {t(UNIT_LABEL_KEYS[product.unit])}
                  </p>
                </div>
                <span
                  className={`nums text-sm font-bold ${
                    product.stock <= 0
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {product.stock <= 0 ? t('outOfStock') : `${product.stock} ${t(UNIT_LABEL_KEYS[product.unit])}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="top-title" className="space-y-2">
        <h2 id="top-title" className="text-lg font-bold">
          {t('topCustomers')}
        </h2>
        {data.top.length === 0 ? (
          <EmptyState title={t('noCustomers')} text={t('noCustomersHint')} />
        ) : (
          <ul className="space-y-2">
            {data.top.map((customer) => (
              <li key={customer.id}>
                <CustomerCard customer={customer} reminderDays={reminderDays} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="recent-title" className="space-y-2">
        <h2 id="recent-title" className="text-lg font-bold">
          {t('recentTransactions')}
        </h2>
        {data.recent.length === 0 ? (
          <EmptyState title={t('noTransactions')} />
        ) : (
          <ul className="space-y-2">
            {data.recent.map((tx) => (
              <li key={tx.id}>
                <TransactionItem tx={tx} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
