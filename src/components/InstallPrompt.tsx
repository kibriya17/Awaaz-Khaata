import { useEffect, useState } from 'react'
import Sheet from './Sheet'
import { useI18n } from '../hooks/useI18n'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>
}

function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const navigatorWithStandalone = window.navigator as Navigator & { standalone?: boolean }
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    navigatorWithStandalone.standalone === true
  )
}

/**
 * Custom install flow:
 * - Android/Chrome: uses the captured `beforeinstallprompt` event.
 * - iPhone/Safari: shows Share → Add to Home Screen instructions.
 * - Already installed: shows a confirmation instead of a button.
 */
export default function InstallPrompt() {
  const { t } = useI18n()
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(isStandalone)
  const [showHelp, setShowHelp] = useState(false)

  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setDeferred(event as BeforeInstallPromptEvent)
    }
    const onInstalled = () => {
      setInstalled(true)
      setDeferred(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const isIos = typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent)

  async function install() {
    if (!deferred) {
      setShowHelp(true)
      return
    }
    try {
      await deferred.prompt()
      const choice = await deferred.userChoice
      if (choice.outcome === 'accepted') setInstalled(true)
    } finally {
      setDeferred(null)
    }
  }

  return (
    <section className="card space-y-2" aria-labelledby="install-section">
      <h2 id="install-section" className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {t('installApp')}
      </h2>
      <p className="text-xs text-slate-500 dark:text-slate-400">{t('installHint')}</p>

      {installed ? (
        <p className="rounded-xl bg-primary-50 p-3 text-sm font-semibold text-primary-800 dark:bg-primary-900/30 dark:text-primary-200">
          {t('installedAlready')}
        </p>
      ) : (
        <button type="button" onClick={() => void install()} className="btn-outline w-full">
          ⬇ {t('installApp')}
        </button>
      )}

      <Sheet open={showHelp} title={t('iosInstallTitle')} onClose={() => setShowHelp(false)}>
        <div className="space-y-3">
          <p className="whitespace-pre-line text-sm leading-relaxed">
            {isIos ? t('iosInstallSteps') : `${t('installOpenHint')}\n\n${t('iosInstallSteps')}`}
          </p>
          <button type="button" onClick={() => setShowHelp(false)} className="btn-primary w-full">
            {t('close')}
          </button>
        </div>
      </Sheet>
    </section>
  )
}
