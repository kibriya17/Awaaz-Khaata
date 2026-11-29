import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import { CheckIcon, MicIcon, UsersIcon } from '../components/Icons'
import { saveShopProfile } from '../services/shop'
import { useAppStore } from '../store/useAppStore'
import { useI18n } from '../hooks/useI18n'
import type { Lang } from '../types'
import type { TKey as TranslationKey } from '../i18n'

const slideKeys = [
  { title: 'slide1Title', text: 'slide1Text', Icon: MicIcon },
  { title: 'slide2Title', text: 'slide2Text', Icon: CheckIcon },
  { title: 'slide3Title', text: 'slide3Text', Icon: UsersIcon },
] as const

/**
 * First-login flow: a 3-slide mic tutorial, then shop/owner/language details.
 * The details are written with `saveShopProfile`, which also creates the shop
 * document if signup could not create it.
 */
export default function Onboarding() {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const user = useAppStore((s) => s.user)
  const shop = useAppStore((s) => s.shop)
  const setLang = useAppStore((s) => s.setLang)
  const setShop = useAppStore((s) => s.setShop)

  const [step, setStep] = useState(0)
  const [shopName, setShopName] = useState(shop?.name ?? '')
  const [ownerName, setOwnerName] = useState(shop?.ownerName ?? '')
  const [language, setLanguage] = useState<Lang>(shop?.language ?? lang)
  const [error, setError] = useState<TranslationKey | null>(null)
  const [saving, setSaving] = useState(false)

  const isFormStep = step === 3

  // Onboarding (tutorial slides + shop/owner name) is strictly a first-time
  // flow: once the profile is complete, never show it again.
  useEffect(() => {
    if (shop?.onboardingComplete) navigate('/', { replace: true })
  }, [shop, navigate])

  function pickLanguage(next: Lang) {
    setLanguage(next)
    setLang(next)
  }

  async function finish() {
    if (!user) return
    if (shopName.trim().length < 2) {
      setError('requiredField')
      return
    }
    setSaving(true)
    setError(null)
    try {
      await saveShopProfile(user.uid, {
        name: shopName.trim(),
        ownerName: ownerName.trim(),
        language,
        theme: shop?.theme ?? 'system',
        voiceReplies: shop?.voiceReplies ?? true,
        reminderDays: shop?.reminderDays,
        templates: shop?.templates,
        onboardingComplete: true,
      })
      // The live shop subscription also updates this; setting it keeps the
      // redirect instant even before the snapshot arrives.
      if (shop) setShop({ ...shop, name: shopName.trim(), ownerName: ownerName.trim(), language, onboardingComplete: true })
      navigate('/', { replace: true })
    } catch (caught) {
      // Usually `permission-denied`: Firestore rules are not deployed yet.
      const code = (caught as { code?: string })?.code ?? ''
      setError(code.includes('permission') ? 'errFirestoreRules' : 'errGeneric')
      if (import.meta.env.DEV) console.error('[onboarding]', caught)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col px-5 py-8">
      <div className="mb-6 flex items-center justify-between">
        <Logo className="h-12 w-12" />
        {!isFormStep && (
          <button type="button" onClick={() => setStep(3)} className="chip bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {t('skip')}
          </button>
        )}
      </div>

      {!isFormStep ? (
        <div className="flex flex-1 flex-col">
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-full bg-primary-100 text-primary-700 dark:bg-primary-900/40 dark:text-primary-300">
              {(() => {
                const SlideIcon = slideKeys[step].Icon
                return <SlideIcon className="h-12 w-12" />
              })()}
            </div>
            <h1 className="text-2xl font-bold">{t(slideKeys[step].title)}</h1>
            <p className="mt-3 max-w-sm text-base text-slate-600 dark:text-slate-300">
              {t(slideKeys[step].text)}
            </p>
          </div>

          <div className="mb-6 flex justify-center gap-2" aria-hidden="true">
            {slideKeys.map((slide, index) => (
              <span
                key={slide.title}
                className={`h-2.5 rounded-full transition-all ${
                  index === step ? 'w-8 bg-primary-600' : 'w-2.5 bg-slate-300 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>

          <div className="flex gap-3">
            {step > 0 && (
              <button type="button" onClick={() => setStep((s) => s - 1)} className="btn-outline flex-1">
                {t('back')}
              </button>
            )}
            <button type="button" onClick={() => setStep((s) => s + 1)} className="btn-primary flex-1">
              {t('next')}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col">
          <h1 className="text-2xl font-bold">{t('detailsTitle')}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t('detailsText')}</p>

          <div className="mt-6 space-y-4">
            <div>
              <label htmlFor="ob-shop" className="field-label">
                {t('shopName')}
              </label>
              <input
                id="ob-shop"
                className="input"
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="الفلاح کریانہ اسٹور"
                autoComplete="organization"
              />
            </div>

            <div>
              <label htmlFor="ob-owner" className="field-label">
                {t('ownerName')}
              </label>
              <input
                id="ob-owner"
                className="input"
                value={ownerName}
                onChange={(e) => setOwnerName(e.target.value)}
                placeholder="محمد اسلم"
                autoComplete="name"
              />
            </div>

            <div>
              <span className="field-label">{t('language')}</span>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label={t('language')}>
                {(['ur', 'en'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => pickLanguage(option)}
                    aria-pressed={language === option}
                    className={`btn ${
                      language === option
                        ? 'bg-primary-600 text-white'
                        : 'bg-white text-slate-700 ring-2 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700'
                    }`}
                  >
                    {option === 'ur' ? t('urdu') : t('english')}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300">
                {t(error)}
              </p>
            )}
          </div>

          <div className="mt-auto flex gap-3 pt-8">
            <button type="button" onClick={() => setStep(2)} className="btn-outline flex-1" disabled={saving}>
              {t('back')}
            </button>
            <button type="button" onClick={finish} className="btn-primary flex-1" disabled={saving}>
              {saving ? t('saving') : t('saveAndStart')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
