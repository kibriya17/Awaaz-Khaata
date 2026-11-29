import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import InstallPrompt from '../components/InstallPrompt'
import { checkAi, type AiHealth } from '../agent/healthCheck'
import { isDemoAccount, seedDemoData } from '../dev/seed'
import { useI18n } from '../hooks/useI18n'
import { signOutNow } from '../services/auth'
import { saveShopProfile } from '../services/shop'
import { useAppStore } from '../store/useAppStore'
import { showToast } from '../store/useToastStore'
import type { Lang, ShopTemplates, Theme } from '../types'

/**
 * Settings: shop identity, language/theme, spoken replies, reminder window,
 * WhatsApp templates, account and logout. Install prompt + demo seed arrive in
 * Phase 5.
 */
export default function Settings() {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const shop = useAppStore((s) => s.shop)
  const user = useAppStore((s) => s.user)
  const theme = useAppStore((s) => s.theme)
  const setLang = useAppStore((s) => s.setLang)
  const setTheme = useAppStore((s) => s.setTheme)
  const setVoiceReplies = useAppStore((s) => s.setVoiceReplies)

  const [shopName, setShopName] = useState(shop?.name ?? '')
  const [ownerName, setOwnerName] = useState(shop?.ownerName ?? '')
  const [reminderDays, setReminderDays] = useState(String(shop?.reminderDays ?? 15))
  const [templates, setTemplates] = useState<ShopTemplates>(
    shop?.templates ?? { receipt: '', reminder: '', payment: '' },
  )
  const [thresholdError, setThresholdError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [seeding, setSeeding] = useState(false)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiResult, setAiResult] = useState<AiHealth | null>(null)
  const [confirmLogout, setConfirmLogout] = useState(false)

  // Keep the form in sync when the shop doc changes (another device, or after save).
  useEffect(() => {
    if (!shop) return
    setShopName(shop.name)
    setOwnerName(shop.ownerName)
    setReminderDays(String(shop.reminderDays))
    setTemplates(shop.templates)
  }, [
    shop?.name,
    shop?.ownerName,
    shop?.reminderDays,
    shop?.templates.receipt,
    shop?.templates.reminder,
    shop?.templates.payment,
    shop,
  ])

  /** Local-first preference writes (theme/language must feel instant). */
  async function persistPreferences(patch: { language?: Lang; theme?: Theme; voiceReplies?: boolean }) {
    if (!user || !shop) return
    try {
      await saveShopProfile(user.uid, {
        name: shop.name,
        ownerName: shop.ownerName,
        language: patch.language ?? lang,
        theme: patch.theme ?? theme,
        voiceReplies: patch.voiceReplies ?? shop.voiceReplies,
        reminderDays: shop.reminderDays,
        templates: shop.templates,
        onboardingComplete: true,
      })
    } catch {
      showToast(t('saveFailed'), { tone: 'error' })
    }
  }

  function changeLanguage(next: Lang) {
    setLang(next)
    void persistPreferences({ language: next })
  }

  function changeTheme(next: Theme) {
    setTheme(next)
    void persistPreferences({ theme: next })
  }

  function toggleVoiceReplies() {
    if (!shop) return
    const next = !shop.voiceReplies
    setVoiceReplies(next)
    void persistPreferences({ voiceReplies: next })
  }

  async function saveAll() {
    if (!user || !shop || busy) return
    const days = Number.parseInt(reminderDays, 10)
    if (!Number.isFinite(days) || days < 1 || days > 365) {
      setThresholdError(true)
      return
    }
    setThresholdError(false)
    setBusy(true)
    try {
      await saveShopProfile(user.uid, {
        name: shopName.trim() || shop.name,
        ownerName: ownerName.trim(),
        language: lang,
        theme,
        voiceReplies: shop.voiceReplies,
        reminderDays: days,
        templates: {
          receipt: templates.receipt.trim() || shop.templates.receipt,
          reminder: templates.reminder.trim() || shop.templates.reminder,
          payment: templates.payment.trim() || shop.templates.payment,
        },
        onboardingComplete: true,
      })
      showToast(t('settingsSaved'))
    } catch {
      showToast(t('saveFailed'), { tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  /** Demo seed — only rendered for the account in VITE_DEMO_EMAIL. */
  async function runSeed() {
    if (!user || seeding) return
    setSeeding(true)
    try {
      const result = await seedDemoData(user.uid)
      showToast(`${t('seedDone')} · ${result.customers} · ${result.products} · ${result.transactions}`)
    } catch (error) {
      const alreadySeeded = error instanceof Error && error.message === 'already_seeded'
      showToast(alreadySeeded ? t('seedExists') : t('saveFailed'), { tone: 'error' })
    } finally {
      setSeeding(false)
    }
  }

  /** Direct Gemini probe so AI/App Check problems are visible without the mic. */
  async function testAi() {
    if (aiBusy) return
    setAiBusy(true)
    setAiResult(null)
    try {
      const result = await checkAi()
      setAiResult(result)
      if (!result.ok && import.meta.env.DEV) console.error('[ai health]', result.message)
    } finally {
      setAiBusy(false)
    }
  }

  async function handleLogout() {
    setBusy(true)
    try {
      await signOutNow()
      navigate('/login', { replace: true })
    } finally {
      setBusy(false)
      setConfirmLogout(false)
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t('navSettings')}</h1>

      <section className="card space-y-3" aria-labelledby="shop-section">
        <h2 id="shop-section" className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {t('settingsShopInfo')}
        </h2>
        <div>
          <label htmlFor="settings-shop" className="field-label">
            {t('shopName')}
          </label>
          <input
            id="settings-shop"
            className="input"
            value={shopName}
            onChange={(event) => setShopName(event.target.value)}
          />
        </div>
        <div>
          <label htmlFor="settings-owner" className="field-label">
            {t('ownerName')}
          </label>
          <input
            id="settings-owner"
            className="input"
            value={ownerName}
            onChange={(event) => setOwnerName(event.target.value)}
          />
        </div>
      </section>

      <section className="card space-y-4" aria-labelledby="prefs-section">
        <h2 id="prefs-section" className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {t('language')} / {t('theme')}
        </h2>

        <div>
          <span className="field-label">{t('language')}</span>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('language')}>
            {(['ur', 'en'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => changeLanguage(option)}
                aria-pressed={lang === option}
                className={`btn ${
                  lang === option
                    ? 'bg-primary-600 text-white'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {option === 'ur' ? t('urdu') : t('english')}
              </button>
            ))}
          </div>
        </div>

        <div>
          <span className="field-label">{t('theme')}</span>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label={t('theme')}>
            {(['light', 'dark', 'system'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => changeTheme(option)}
                aria-pressed={theme === option}
                className={`btn px-2 text-sm ${
                  theme === option
                    ? 'bg-primary-600 text-white'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                }`}
              >
                {t(option)}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
          <div className="min-w-0">
            <p className="text-sm font-semibold">{t('voiceReplies')}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('voiceRepliesHint')}</p>
          </div>
          <button
            type="button"
            onClick={toggleVoiceReplies}
            role="switch"
            aria-checked={shop?.voiceReplies ?? false}
            aria-label={t('voiceReplies')}
            className={`relative h-8 w-14 shrink-0 rounded-full transition ${
              shop?.voiceReplies ? 'bg-primary-600' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${
                shop?.voiceReplies ? 'start-7' : 'start-1'
              }`}
            />
          </button>
        </div>
      </section>

      <section className="card space-y-3" aria-labelledby="reminder-section">
        <h2 id="reminder-section" className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {t('reminderDaysLabel')}
        </h2>
        <div>
          <label htmlFor="settings-days" className="field-label">
            {t('reminderDaysLabel')}
          </label>
          <input
            id="settings-days"
            className="input nums"
            inputMode="numeric"
            dir="ltr"
            value={reminderDays}
            onChange={(event) => {
              setReminderDays(event.target.value)
              setThresholdError(false)
            }}
            aria-invalid={thresholdError}
            aria-describedby="days-help"
          />
          <p id="days-help" className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t('reminderDaysHint')}
          </p>
          {thresholdError && (
            <p role="alert" className="mt-1 text-sm font-semibold text-red-600 dark:text-red-400">
              {t('invalidThreshold')}
            </p>
          )}
        </div>
      </section>

      <section className="card space-y-3" aria-labelledby="templates-section">
        <h2 id="templates-section" className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {t('templatesTitle')}
        </h2>
        <p className="rounded-xl bg-slate-50 p-2 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          {t('templatesHint')}
        </p>

        {(
          [
            ['receipt', 'templateReceipt'],
            ['reminder', 'templateReminder'],
            ['payment', 'templatePayment'],
          ] as const
        ).map(([key, label]) => (
          <div key={key}>
            <label htmlFor={`template-${key}`} className="field-label">
              {t(label)}
            </label>
            <textarea
              id={`template-${key}`}
              className="input min-h-[110px] leading-relaxed"
              value={templates[key]}
              onChange={(event) =>
                setTemplates((current) => ({ ...current, [key]: event.target.value }))
              }
            />
          </div>
        ))}
      </section>

      <button type="button" onClick={saveAll} className="btn-primary w-full" disabled={busy}>
        {busy ? t('saving') : t('saveChanges')}
      </button>

      <section className="card space-y-3" aria-labelledby="ai-section">
        <h2 id="ai-section" className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {t('aiStatus')}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">{t('aiStatusHint')}</p>
        <button type="button" onClick={() => void testAi()} disabled={aiBusy} className="btn-outline w-full">
          {aiBusy ? t('aiTesting') : t('aiTest')}
        </button>
        {aiResult && (
          <div
            className={`rounded-xl p-3 text-xs ${
              aiResult.ok
                ? 'bg-primary-50 text-primary-800 dark:bg-primary-900/30 dark:text-primary-200'
                : 'bg-red-50 text-red-800 dark:bg-red-500/10 dark:text-red-200'
            }`}
          >
            <p className="text-sm font-bold">{aiResult.ok ? t('aiOk') : t('aiError')}</p>
            <p className="mt-1 font-mono text-[11px] break-words opacity-80">{aiResult.message}</p>
            <p className="mt-1 font-mono text-[11px] opacity-60">model: {aiResult.model}</p>
          </div>
        )}
      </section>

      <InstallPrompt />

      {isDemoAccount(user?.email) && (
        <section className="card space-y-3" aria-labelledby="demo-section">
          <h2 id="demo-section" className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {t('demoData')}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('demoDataHint')}</p>
          <button
            type="button"
            onClick={() => void runSeed()}
            disabled={seeding}
            className="btn-outline w-full"
          >
            {seeding ? t('seeding') : t('seedDemo')}
          </button>
        </section>
      )}

      <section className="card space-y-3" aria-labelledby="account-section">
        <h2 id="account-section" className="text-sm font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          {t('account')}
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {t('signedInAs')}:{' '}
          <span dir="ltr" className="font-semibold">
            {user?.email ?? '—'}
          </span>
        </p>

        {!confirmLogout ? (
          <button type="button" onClick={() => setConfirmLogout(true)} className="btn-outline w-full">
            {t('logout')}
          </button>
        ) : (
          <div className="space-y-2 rounded-2xl bg-red-50 p-3 dark:bg-red-500/10">
            <p className="text-sm font-semibold text-red-700 dark:text-red-300">{t('logoutConfirm')}</p>
            <div className="flex gap-2">
              <button type="button" onClick={handleLogout} className="btn-danger flex-1" disabled={busy}>
                {busy ? t('working') : t('logout')}
              </button>
              <button type="button" onClick={() => setConfirmLogout(false)} className="btn-secondary flex-1">
                {t('cancel')}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
