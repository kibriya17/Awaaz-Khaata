import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import Logo from '../components/Logo'
import { EyeIcon, EyeOffIcon, GoogleIcon } from '../components/Icons'
import {
  authErrorCode,
  authErrorKey,
  demoCredentials,
  signIn,
  signInWithGoogle,
  signUp,
} from '../services/auth'
import { firebaseConfigIssues, isFirebaseConfigured } from '../services/firebase'
import { saveShopProfile } from '../services/shop'
import { useAppStore } from '../store/useAppStore'
import { useI18n } from '../hooks/useI18n'
import type { TKey } from '../i18n'

type Mode = 'login' | 'signup'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function Login() {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const setLang = useAppStore((s) => s.setLang)
  const user = useAppStore((s) => s.user)
  const shop = useAppStore((s) => s.shop)
  const shopLoaded = useAppStore((s) => s.shopLoaded)
  const shopError = useAppStore((s) => s.shopError)
  const authReady = useAppStore((s) => s.authReady)

  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [shopName, setShopName] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState<Record<string, TKey>>({})
  const [formError, setFormError] = useState<TKey | null>(null)
  const [errorCode, setErrorCode] = useState<string | null>(null)
  const [busy, setBusy] = useState<'form' | 'demo' | 'google' | null>(null)

  /**
   * After a successful sign-in we MUST leave this screen: go to onboarding when
   * the shop profile is missing/incomplete, otherwise to the dashboard. Without
   * this the app looked frozen if the Firestore read failed.
   */
  useEffect(() => {
    if (!authReady || !user || !shopLoaded) return
    navigate(shop?.onboardingComplete ? '/' : '/onboarding', { replace: true })
  }, [authReady, user, shopLoaded, shop, navigate])

  function validate(): boolean {
    const next: Record<string, TKey> = {}
    if (!emailPattern.test(email.trim())) next.email = 'invalidEmail'
    if (password.length < 6) next.password = 'shortPassword'
    if (mode === 'signup' && shopName.trim().length < 2) next.shopName = 'requiredField'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setFormError(null)
    if (!validate() || busy) return

    setBusy('form')
    setErrorCode(null)

    let account
    try {
      account = mode === 'signup' ? await signUp(email, password) : await signIn(email, password)
    } catch (error) {
      // Auth failed — show the real reason and the raw Firebase code.
      setFormError(authErrorKey(error))
      setErrorCode(authErrorCode(error))
      if (import.meta.env.DEV) console.error('[auth]', error)
      setBusy(null)
      return
    }

    // Signup creates the shop document immediately so onboarding can prefill it.
    // A failure here is usually undeployed Firestore rules — say so explicitly.
    if (mode === 'signup') {
      try {
        await saveShopProfile(account.uid, {
          name: shopName.trim(),
          ownerName: '',
          language: lang,
          onboardingComplete: false,
        })
      } catch (error) {
        setFormError('errShopSave')
        setErrorCode(authErrorCode(error))
        if (import.meta.env.DEV) console.error('[shop profile]', error)
      }
    }
    setBusy(null)
  }

  async function handleGoogle() {
    setFormError(null)
    setErrorCode(null)
    setBusy('google')
    try {
      // The effect above navigates: onboarding for a brand-new user,
      // straight to the dashboard for an existing one.
      await signInWithGoogle()
    } catch (error) {
      const code = authErrorCode(error)
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setBusy(null)
        return
      }
      setFormError(
        code === 'auth/operation-not-allowed' ? 'errGoogleDisabled' : authErrorKey(error),
      )
      setErrorCode(code)
      if (import.meta.env.DEV) console.error('[google auth]', error)
    } finally {
      setBusy(null)
    }
  }

  async function handleDemo() {
    setFormError(null)
    setErrorCode(null)
    const demo = demoCredentials()
    if (!demo) {
      setFormError('demoNotConfigured')
      return
    }
    setBusy('demo')
    try {
      await signIn(demo.email, demo.password)
    } catch (error) {
      setFormError(authErrorKey(error))
      setErrorCode(authErrorCode(error))
      if (import.meta.env.DEV) console.error('[demo auth]', error)
    } finally {
      setBusy(null)
    }
  }

  const disabled = busy !== null

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-6 flex justify-end">
        <div className="flex rounded-full bg-white p-1 shadow-card dark:bg-slate-900" role="group" aria-label={t('language')}>
          <button
            type="button"
            onClick={() => setLang('ur')}
            aria-pressed={lang === 'ur'}
            className={`min-h-[40px] rounded-full px-4 text-sm font-semibold ${
              lang === 'ur' ? 'bg-primary-600 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            اردو
          </button>
          <button
            type="button"
            onClick={() => setLang('en')}
            aria-pressed={lang === 'en'}
            className={`min-h-[40px] rounded-full px-4 text-sm font-semibold ${
              lang === 'en' ? 'bg-primary-600 text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            English
          </button>
        </div>
      </div>

      <div className="mb-6 flex flex-col items-center text-center">
        <Logo className="h-20 w-20" />
        <h1 className="mt-4 text-2xl font-bold">{t('appName')}</h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t('tagline')}</p>
      </div>

      {!isFirebaseConfigured && (
        <div className="mb-4 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <p className="font-bold">{t('firebaseMissingTitle')}</p>
          <p className="mt-1">{t('firebaseMissingText')}</p>
        </div>
      )}

      {firebaseConfigIssues.length > 0 && (
        <div className="mb-4 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
          <p className="text-sm font-bold">{t('configIssuesTitle')}</p>
          <ul className="mt-1 list-disc space-y-1 ps-4">
            {firebaseConfigIssues.map((issue) => (
              <li key={issue}>{issue}</li>
            ))}
          </ul>
        </div>
      )}

      {shopError && (
        <div className="mb-4 rounded-2xl border-2 border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-200">
          <p className="font-bold">{t('errFirestoreRules')}</p>
          <p className="mt-1 break-words font-mono text-[11px] opacity-80">{shopError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-2 min-h-[40px] rounded-xl bg-white px-3 text-sm font-bold text-red-700 dark:bg-slate-900 dark:text-red-300"
          >
            {t('retry')}
          </button>
        </div>
      )}

      <div className="card">
        <div className="mb-5 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
          {(['login', 'signup'] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => {
                setMode(item)
                setErrors({})
                setFormError(null)
              }}
              aria-pressed={mode === item}
              className={`min-h-[48px] rounded-xl text-sm font-bold transition ${
                mode === item
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              {t(item)}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {mode === 'signup' && (
            <div>
              <label htmlFor="shopName" className="field-label">
                {t('shopName')}
              </label>
              <input
                id="shopName"
                className={`input ${errors.shopName ? 'input-error' : ''}`}
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                autoComplete="organization"
                placeholder="الفلاح کریانہ اسٹور"
                aria-invalid={Boolean(errors.shopName)}
                aria-describedby={errors.shopName ? 'shopName-error' : undefined}
              />
              {errors.shopName && (
                <p id="shopName-error" className="mt-1 text-sm text-red-600 dark:text-red-400">
                  {t(errors.shopName)}
                </p>
              )}
            </div>
          )}

          <div>
            <label htmlFor="email" className="field-label">
              {t('email')}
            </label>
            <input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              dir="ltr"
              className={`input ${errors.email ? 'input-error' : ''}`}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'email-error' : undefined}
            />
            {errors.email && (
              <p id="email-error" className="mt-1 text-sm text-red-600 dark:text-red-400">
                {t(errors.email)}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="field-label">
              {t('password')}
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                dir="ltr"
                className={`input pe-14 ${errors.password ? 'input-error' : ''}`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={Boolean(errors.password)}
                aria-describedby={errors.password ? 'password-error' : undefined}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute inset-y-0 end-2 my-auto flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {showPassword ? <EyeOffIcon className="h-5 w-5" /> : <EyeIcon className="h-5 w-5" />}
              </button>
            </div>
            {errors.password && (
              <p id="password-error" className="mt-1 text-sm text-red-600 dark:text-red-400">
                {t(errors.password)}
              </p>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-700 dark:bg-red-500/10 dark:text-red-300"
            >
              <p>{t(formError)}</p>
              {errorCode && (
                <p className="mt-1 break-words font-mono text-[11px] font-normal opacity-75">
                  {errorCode}
                </p>
              )}
            </div>
          )}

          <button type="submit" className="btn-primary w-full" disabled={disabled}>
            {busy === 'form' ? t('working') : mode === 'login' ? t('signInButton') : t('signUpButton')}
          </button>
        </form>

        <button
          type="button"
          onClick={() => void handleGoogle()}
          className="btn-outline mt-3 w-full gap-2"
          disabled={disabled}
        >
          {busy === 'google' ? (
            t('working')
          ) : (
            <>
              <GoogleIcon className="h-5 w-5" />
              {t('continueWithGoogle')}
            </>
          )}
        </button>

        <div className="my-5 flex items-center gap-3">
          <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">Demo</span>
          <span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
        </div>

        <button type="button" onClick={handleDemo} className="btn-outline w-full" disabled={disabled}>
          {busy === 'demo' ? t('working') : t('tryDemo')}
        </button>
        <p className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400">{t('demoHint')}</p>
      </div>
    </div>
  )
}
