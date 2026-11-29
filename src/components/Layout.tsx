import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import BottomNav from './BottomNav'
import Logo from './Logo'
import MicButton from './MicButton'
import OfflineBanner from './OfflineBanner'
import Toast from './Toast'
import VoiceSheet from './VoiceSheet'
import { useAppStore } from '../store/useAppStore'
import { useI18n } from '../hooks/useI18n'

/**
 * Centered phone-width shell used by every signed-in screen.
 * The floating mic button is mounted here in Phase 3 so it is visible on every
 * main screen without each page re-adding it.
 */
export default function Layout() {
  const shop = useAppStore((s) => s.shop)
  const { t } = useI18n()
  const [voiceOpen, setVoiceOpen] = useState(false)

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col">
      <OfflineBanner />
      <header className="sticky top-0 z-20 border-b border-slate-200/60 bg-white/75 px-4 py-2.5 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/75">
        <div className="flex items-center gap-3">
          <Logo className="h-9 w-9 rounded-xl shadow-card" />
          <div className="min-w-0">
            <p className="truncate text-base font-bold leading-tight text-slate-900 dark:text-white">
              {shop?.name || t('appName')}
            </p>
            <p className="truncate text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
              {t('appName')}
            </p>
          </div>
        </div>
      </header>

      <main className="flex-1 px-4 pb-32 pt-4">
        <Outlet />
      </main>

      {/* Floating mic on every main screen; opens the voice assistant sheet. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-30 mx-auto flex w-full max-w-md justify-end pe-4">
        <div className="pointer-events-auto">
          <MicButton onClick={() => setVoiceOpen(true)} />
        </div>
      </div>

      <BottomNav />
      <Toast />
      <VoiceSheet open={voiceOpen} onClose={() => setVoiceOpen(false)} />
    </div>
  )
}
