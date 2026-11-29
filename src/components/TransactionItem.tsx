import { useState } from 'react'
import { useI18n } from '../hooks/useI18n'
import { formatCurrency } from '../utils/currency'
import { formatDateTime } from '../utils/dates'
import type { Transaction } from '../types'

interface Props {
  tx: Transaction
  onDelete?: (tx: Transaction) => Promise<void>
  onRestore?: (tx: Transaction) => Promise<void>
  busy?: boolean
}

/** One ledger row. Deletion is a soft delete (undoable from the toast). */
export default function TransactionItem({ tx, onDelete, onRestore, busy = false }: Props) {
  const { t } = useI18n()
  const [confirming, setConfirming] = useState(false)
  const isCredit = tx.type === 'credit'

  const summary = isCredit
    ? tx.items.length
      ? tx.items.map((item) => `${item.qty} ${item.unit} ${item.name}`).join('، ')
      : t('credit')
    : t('payment')

  return (
    <div className={`card ${tx.deleted ? 'opacity-60' : ''}`}>
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
            isCredit
              ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
              : 'bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300'
          }`}
          aria-hidden="true"
        >
          {isCredit ? '↑' : '↓'}
        </span>

        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{summary}</p>
          <p className="nums text-xs text-slate-500 dark:text-slate-400">
            {formatDateTime(tx.createdAt)}
          </p>
          {tx.note && (
            <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">{tx.note}</p>
          )}
          <div className="mt-1 flex flex-wrap gap-2 text-[11px] font-semibold">
            {tx.editedAt && !tx.deleted && (
              <span className="text-amber-700 dark:text-amber-400">{t('edited')}</span>
            )}
            {tx.deleted && <span className="text-red-600 dark:text-red-400">{t('deletedMark')}</span>}
            {tx.source === 'voice' && (
              <span className="text-slate-400 dark:text-slate-500" aria-label="voice">
                🎙
              </span>
            )}
          </div>
        </div>

        <p
          className={`nums shrink-0 text-base font-bold ${
            isCredit ? 'text-amber-700 dark:text-amber-400' : 'text-primary-700 dark:text-primary-400'
          }`}
        >
          {isCredit ? '+' : '−'}
          {formatCurrency(tx.amount)}
        </p>
      </div>

      {(onDelete || onRestore) && (
        <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
          {tx.deleted && onRestore ? (
            <button
              type="button"
              onClick={() => void onRestore(tx)}
              disabled={busy}
              className="min-h-[40px] rounded-xl px-3 text-sm font-semibold text-primary-700 hover:bg-primary-50 disabled:opacity-50 dark:text-primary-400 dark:hover:bg-primary-900/30"
            >
              {t('undo')}
            </button>
          ) : null}

          {!tx.deleted && onDelete ? (
            confirming ? (
              <>
                <button
                  type="button"
                  onClick={() => void onDelete(tx)}
                  disabled={busy}
                  className="min-h-[40px] rounded-xl bg-red-600 px-3 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {busy ? t('working') : t('delete')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(false)}
                  className="min-h-[40px] rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  {t('cancel')}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirming(true)}
                className="min-h-[40px] rounded-xl px-3 text-sm font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
              >
                {t('delete')}
              </button>
            )
          ) : null}
        </div>
      )}
    </div>
  )
}
