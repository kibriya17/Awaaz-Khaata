import { useI18n } from '../hooks/useI18n'
import { ChevronIcon } from './Icons'

interface Props {
  /** Zero-based page index. */
  page: number
  pageCount: number
  total: number
  pageSize: number
  onChange: (page: number) => void
}

/** Prev / next pager used by the customer and product lists. */
export default function Pagination({ page, pageCount, total, pageSize, onChange }: Props) {
  const { t } = useI18n()
  if (pageCount <= 1) return null

  const from = page * pageSize + 1
  const to = Math.min(total, (page + 1) * pageSize)

  return (
    <nav
      className="flex items-center justify-between gap-2 rounded-2xl bg-white px-2 py-2 ring-1 ring-slate-900/[0.06] dark:bg-slate-900 dark:ring-white/[0.06]"
      aria-label={t('paginationLabel')}
    >
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={page === 0}
        className="btn text-sm text-slate-700 disabled:opacity-40 dark:text-slate-200"
      >
        <ChevronIcon className="h-4 w-4 rtl:rotate-180" />
        {t('prevPage')}
      </button>

      <p className="nums text-xs font-bold text-slate-500 dark:text-slate-400">
        {from}–{to} / {total}
      </p>

      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={page >= pageCount - 1}
        className="btn text-sm text-slate-700 disabled:opacity-40 dark:text-slate-200"
      >
        {t('nextPage')}
        <ChevronIcon className="h-4 w-4 ltr:rotate-180" />
      </button>
    </nav>
  )
}
