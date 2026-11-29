import { Link } from 'react-router-dom'
import { useI18n } from '../hooks/useI18n'
import { formatCurrency } from '../utils/currency'
import { isReminderDue } from '../utils/dates'
import { maskPhone } from '../utils/phone'
import { ChevronIcon } from './Icons'
import type { Customer } from '../types'

interface Props {
  customer: Customer
  reminderDays: number
}

export default function CustomerCard({ customer, reminderDays }: Props) {
  const { t } = useI18n()
  const overdue =
    isReminderDue(customer.lastPaymentAt, customer.createdAt, reminderDays, customer.balance) &&
    customer.balance > 0

  const initials = customer.name.trim().slice(0, 1) || '?'

  return (
    <Link
      to={`/customers/${customer.id}`}
      className="card flex items-center gap-3 transition active:scale-[0.99]"
      aria-label={`${customer.name} ${formatCurrency(customer.balance)}`}
    >
      <span
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg font-bold ${
          overdue
            ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300'
            : 'bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300'
        }`}
        aria-hidden="true"
      >
        {initials}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate font-bold">{customer.name}</p>
          {overdue && (
            <span className="chip min-h-0 bg-red-100 px-2 py-0.5 text-[11px] text-red-700 dark:bg-red-500/20 dark:text-red-300">
              {t('overdue')}
            </span>
          )}
        </div>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
          {customer.nickname || (customer.phone ? maskPhone(customer.phone) : t('noPhone'))}
        </p>
      </div>

      <div className="text-end">
        <p
          className={`nums text-base font-bold ${
            customer.balance > 0
              ? overdue
                ? 'text-red-600 dark:text-red-400'
                : 'text-slate-900 dark:text-slate-100'
              : customer.balance < 0
                ? 'text-primary-700 dark:text-primary-400'
                : 'text-slate-400'
          }`}
        >
          {formatCurrency(customer.balance)}
        </p>
        {customer.balance < 0 && (
          <p className="text-[11px] font-semibold text-primary-700 dark:text-primary-400">
            {t('advance')}
          </p>
        )}
      </div>

      <ChevronIcon className="h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600 rtl:rotate-180" />
    </Link>
  )
}
