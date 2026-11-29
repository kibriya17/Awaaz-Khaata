import Logo from './Logo'
import { useI18n } from '../hooks/useI18n'

/** Full-screen loading state shown while auth/shop data resolve. */
export default function Splash() {
  const { t } = useI18n()
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-100 px-6 dark:bg-slate-950">
      <Logo className="h-20 w-20 animate-pulse" />
      <p className="text-base font-semibold text-slate-600 dark:text-slate-300">{t('loading')}</p>
    </div>
  )
}
