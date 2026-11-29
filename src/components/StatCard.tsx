import type { ReactNode } from 'react'

interface Props {
  label: string
  value: string
  hint?: string
  tone?: 'default' | 'credit' | 'payment' | 'danger'
  icon?: ReactNode
}

const toneClasses: Record<NonNullable<Props['tone']>, string> = {
  default: 'text-slate-900 dark:text-slate-100',
  credit: 'text-amber-700 dark:text-amber-400',
  payment: 'text-primary-700 dark:text-primary-400',
  danger: 'text-red-600 dark:text-red-400',
}

/** Compact statistic tile used on the dashboard and reports. */
export default function StatCard({ label, value, hint, tone = 'default', icon }: Props) {
  return (
    <div className="card">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {label}
        </p>
        {icon && <span className="text-slate-400 dark:text-slate-500">{icon}</span>}
      </div>
      <p className={`nums mt-1 text-2xl font-extrabold ${toneClasses[tone]}`}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  )
}
