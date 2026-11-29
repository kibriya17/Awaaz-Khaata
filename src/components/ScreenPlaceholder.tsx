import { useI18n } from '../hooks/useI18n'

interface Props {
  title: string
  note?: string
}

/**
 * Rendered by screens that are delivered in a later build phase.
 * Keeps navigation fully functional while the app is built phase by phase.
 */
export default function ScreenPlaceholder({ title, note }: Props) {
  const { t } = useI18n()
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="card text-center">
        <p className="text-slate-600 dark:text-slate-300">{note ?? t('phaseComingSoon')}</p>
      </div>
    </div>
  )
}
