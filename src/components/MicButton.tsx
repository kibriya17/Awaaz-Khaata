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
      className="relative flex h-16 w-16 items-center justify-center rounded-full bg-primary-600 text-white
        shadow-lg shadow-primary-600/40 transition active:scale-95 disabled:opacity-60"
    >
      <span
        className="absolute inset-0 -z-10 animate-ping rounded-full bg-primary-600/30"
        aria-hidden="true"
      />
      <MicIcon className="h-7 w-7" />
    </button>
  )
}
