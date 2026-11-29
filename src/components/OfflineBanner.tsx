import { useEffect, useState } from 'react'
import { useI18n } from '../hooks/useI18n'

/**
 * Shows a slim banner when the browser is offline. Firestore keeps writes in
 * its offline queue, so manual entries are not lost.
 */
export default function OfflineBanner() {
  const { t } = useI18n()
  const [online, setOnline] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  if (online) return null

  return (
    <div
      role="status"
      className="bg-amber-500 px-4 py-1.5 text-center text-xs font-bold text-white dark:bg-amber-600"
    >
      ⚠ {t('offlineBanner')}
    </div>
  )
}
