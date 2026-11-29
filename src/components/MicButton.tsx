import { useI18n } from '../hooks/useI18n'
import { MicIcon } from './Icons'

interface Props {
  onClick: () => void
  disabled?: boolean
}

/** Large floating mic, visible on every main screen. */
export default function MicButton({ onClick, disabled = false }: Props) {
  const { t } = useI18n()

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={t('micLabel')}
      className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-b from-primary-500
        to-primary-700 text-white shadow-lift ring-4 ring-white/70 transition active:scale-95
        disabled:opacity-60 dark:ring-slate-950/60"
    >
      <MicIcon className="h-7 w-7" />
    </button>
  )
}
