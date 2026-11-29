import { useI18n } from '../hooks/useI18n'
import type { Clarification } from '../agent/types'

interface Props {
  clarification: Clarification
  onPick: (option: string) => void
  onCancel: () => void
  busy?: boolean
}

/** Tappable answers — the shopkeeper can also just speak again instead. */
export default function ClarifyOptions({ clarification, onPick, onCancel, busy }: Props) {
  const { t } = useI18n()

  return (
    <section
      aria-label={t('clarifyTitle')}
      className="rounded-2xl border-2 border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-500/10"
    >
      <h3 className="text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
        {t('clarifyTitle')}
      </h3>
      <p className="mt-1 text-sm font-semibold text-amber-900 dark:text-amber-100">
        {clarification.question}
      </p>

      {clarification.options.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {clarification.options.map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => onPick(option)}
              disabled={busy}
              className="min-h-[44px] rounded-full bg-white px-4 text-sm font-semibold text-slate-800 shadow-sm ring-1 ring-amber-200 disabled:opacity-50 dark:bg-slate-900 dark:text-slate-100 dark:ring-amber-500/30"
            >
              {option}
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={onCancel}
        className="mt-3 min-h-[44px] text-sm font-semibold text-amber-900 underline-offset-4 hover:underline dark:text-amber-200"
      >
        {t('cancel')}
      </button>
    </section>
  )
}
