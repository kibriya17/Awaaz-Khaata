import { useState, type FormEvent } from 'react'
import { useI18n } from '../hooks/useI18n'
import { formatCurrency, parseNumber, round2 } from '../utils/currency'
import type { TKey } from '../i18n'

interface Props {
  balance: number
  initialAmount?: number
  initialNote?: string
  onSubmit: (input: { amount: number; note: string }) => Promise<void>
  onCancel: () => void
  busy?: boolean
}

/** Records a payment. Overpaying is allowed and becomes an advance. */
export default function PaymentForm({
  balance,
  initialAmount,
  initialNote,
  onSubmit,
  onCancel,
  busy,
}: Props) {
  const { t } = useI18n()
  const [amount, setAmount] = useState(initialAmount ? String(initialAmount) : '')
  const [note, setNote] = useState(initialNote ?? '')
  const [error, setError] = useState<TKey | null>(null)

  const parsed = round2(parseNumber(amount))
  const preview = Number.isFinite(parsed) && parsed > 0 ? round2(balance - parsed) : null
  const isAdvance = preview !== null && preview < 0

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('amountRequired')
      return
    }
    setError(null)
    try {
      await onSubmit({ amount: parsed, note: note.trim() })
    } catch {
      setError('saveFailed')
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {t('balance')}
        </p>
        <p className="nums text-xl font-bold">{formatCurrency(balance)}</p>
      </div>

      <div>
        <label htmlFor="payment-amount" className="field-label">
          {t('amount')}
        </label>
        <input
          id="payment-amount"
          className="input nums text-lg"
          inputMode="decimal"
          dir="ltr"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          placeholder="1500"
          autoFocus
        />
      </div>

      {preview !== null && (
        <div className="flex items-center justify-between rounded-2xl bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800/60">
          <span className="text-slate-500 dark:text-slate-400">
            {isAdvance ? t('advance') : t('newBalance')}
          </span>
          <span className={`nums font-bold ${isAdvance ? 'text-primary-700 dark:text-primary-400' : ''}`}>
            {formatCurrency(Math.abs(preview))}
          </span>
        </div>
      )}

      {isAdvance && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
          {t('paymentAdvanceWarning')}
        </p>
      )}

      <div>
        <label htmlFor="payment-note" className="field-label">
          {t('note')} <span className="font-normal text-slate-400">({t('optional')})</span>
        </label>
        <input
          id="payment-note"
          className="input"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={t('note')}
        />
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300">
          {t(error)}
        </p>
      )}

      <div className="flex gap-2">
        <button type="submit" className="btn-primary flex-1" disabled={busy}>
          {busy ? t('saving') : t('saveEntry')}
        </button>
        <button type="button" onClick={onCancel} className="btn-secondary flex-1" disabled={busy}>
          {t('cancel')}
        </button>
      </div>
    </form>
  )
}
