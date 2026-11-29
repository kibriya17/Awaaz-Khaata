import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import EmptyState from '../components/EmptyState'
import { useI18n } from '../hooks/useI18n'
import { subscribeCustomers } from '../services/customers'
import { buildReminderMessage, buildWhatsAppLink } from '../services/whatsapp'
import { useAppStore } from '../store/useAppStore'
import { formatCurrency } from '../utils/currency'
import { daysSince, isReminderDue } from '../utils/dates'
import { formatPhone } from '../utils/phone'
import type { Customer } from '../types'

export default function RemindersDue() {
  const { t } = useI18n()
  const user = useAppStore((s) => s.user)
  const shop = useAppStore((s) => s.shop)
  const uid = user?.uid ?? ''
  const reminderDays = shop?.reminderDays ?? 15

  const [customers, setCustomers] = useState<Customer[] | null>(null)
  const [index, setIndex] = useState(0)

  useEffect(() => {
    if (!uid) return
    return subscribeCustomers(uid, setCustomers, () => setCustomers([]))
  }, [uid])

  const due = useMemo(
    () =>
      (customers ?? [])
        .filter(
          (customer) =>
            customer.balance > 0 &&
            isReminderDue(customer.lastPaymentAt, customer.createdAt, reminderDays, customer.balance),
        )
        .sort((a, b) => b.balance - a.balance),
    [customers, reminderDays],
  )

  const current = index < due.length ? due[index] : null

  function sendReminder(customer: Customer) {
    if (!shop || !customer.phone) return
    const message = buildReminderMessage({
      template: shop.templates.reminder,
      customerName: customer.name,
      shopName: shop.name,
      balance: customer.balance,
    })
    window.open(buildWhatsAppLink(customer.phone, message), '_blank', 'noopener,noreferrer')
    setIndex((value) => value + 1)
  }

  if (customers === null) {
    return (
      <div className="space-y-4" aria-hidden="true">
        <div className="card h-16 animate-pulse bg-slate-200/60 dark:bg-slate-800" />
        <div className="card h-64 animate-pulse bg-slate-200/60 dark:bg-slate-800" />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{t('remindersTitle')}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t('remindersHint')}</p>
      </div>

      {due.length === 0 && (
        <EmptyState
          title={t('noReminders')}
          icon={<span className="text-2xl">✅</span>}
          action={
            <Link to="/customers" className="btn-outline w-full">
              {t('navCustomers')}
            </Link>
          }
        />
      )}

      {due.length > 0 && !current && (
        <EmptyState
          title={t('allDone')}
          icon={<span className="text-2xl">✅</span>}
          action={
            <button type="button" onClick={() => setIndex(0)} className="btn-outline w-full">
              {t('remindersTitle')}
            </button>
          }
        />
      )}

      {current && (
        <>
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span className="nums">
              {index + 1} / {due.length}
            </span>
            <span>
              {reminderDays} {t('daysUnit')}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-primary-600 transition-all"
              style={{ width: `${((index + 1) / due.length) * 100}%` }}
            />
          </div>

          <section className="card space-y-3" aria-label={current.name}>
            <div>
              <p className="text-xl font-bold">{current.name}</p>
              {current.nickname && (
                <p className="text-sm text-slate-500 dark:text-slate-400">{current.nickname}</p>
              )}
              <p className="nums mt-1 text-xs text-slate-500 dark:text-slate-400" dir="ltr">
                {formatPhone(current.phone) || t('noPhone')}
              </p>
            </div>

            <div className="rounded-xl bg-red-50 p-3 dark:bg-red-500/10">
              <p className="text-xs font-semibold uppercase tracking-wide text-red-700 dark:text-red-300">
                {t('balance')}
              </p>
              <p className="nums text-2xl font-extrabold text-red-700 dark:text-red-300">
                {formatCurrency(current.balance)}
              </p>
              <p className="text-xs text-red-700/80 dark:text-red-300/80">
                {daysSince(current.lastPaymentAt ?? current.createdAt)} {t('daysUnit')} ·{' '}
                {t('daysNoPayment')}
              </p>
            </div>

            <button
              type="button"
              onClick={() => sendReminder(current)}
              disabled={!current.phone}
              className="btn-primary w-full bg-[#25D366] hover:bg-[#1ebe5b] disabled:opacity-50"
            >
              {t('sendReminder')}
            </button>
            {!current.phone && (
              <p className="text-center text-xs font-semibold text-amber-700 dark:text-amber-400">
                {t('noPhoneHint')}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              {current.phone ? (
                <a href={`tel:${current.phone}`} className="btn-outline text-sm">
                  {t('call')}
                </a>
              ) : (
                <button type="button" disabled className="btn-outline text-sm">
                  {t('call')}
                </button>
              )}
              <Link to={`/customers/${current.id}`} className="btn-outline text-sm">
                {t('history')}
              </Link>
            </div>

            <button
              type="button"
              onClick={() => setIndex((value) => value + 1)}
              className="btn-secondary w-full"
            >
              {t('nextCustomer')} →
            </button>
          </section>
        </>
      )}
    </div>
  )
}
