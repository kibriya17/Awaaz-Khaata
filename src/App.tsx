import { useEffect, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { onAuthStateChanged } from 'firebase/auth'
import { auth, isFirebaseConfigured } from './services/firebase'
import { subscribeShop } from './services/shop'
import { useAppStore } from './store/useAppStore'
import { useI18n } from './hooks/useI18n'
import Layout from './components/Layout'
import Splash from './components/Splash'
import Logo from './components/Logo'
import Login from './pages/Login'
import Onboarding from './pages/Onboarding'
import Home from './pages/Home'
import Customers from './pages/Customers'
import CustomerDetail from './pages/CustomerDetail'
import Products from './pages/Products'
import Reports from './pages/Reports'
import RemindersDue from './pages/RemindersDue'
import Settings from './pages/Settings'

/** Signed-in + finished onboarding. Everything under the shell requires it. */
function RequireSession({ children }: { children: ReactNode }) {
  const authReady = useAppStore((s) => s.authReady)
  const user = useAppStore((s) => s.user)
  const shop = useAppStore((s) => s.shop)
  const shopLoaded = useAppStore((s) => s.shopLoaded)

  if (!authReady) return <Splash />
  if (!user) return <Navigate to="/login" replace />
  if (!shopLoaded) return <Splash />
  if (!shop || !shop.onboardingComplete) return <Navigate to="/onboarding" replace />
  return <>{children}</>
}

/** Requires a user but allows an unfinished shop profile (onboarding route). */
function RequireUser({ children }: { children: ReactNode }) {
  const authReady = useAppStore((s) => s.authReady)
  const user = useAppStore((s) => s.user)
  if (!authReady) return <Splash />
  if (!user) return <Navigate to="/login" replace />
  return <>{children}</>
}

/** Shown when `.env` has no Firebase config, instead of a broken app. */
function MissingConfig() {
  const { t } = useI18n()
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-6 text-center">
      <Logo className="h-20 w-20" />
      <h1 className="mt-6 text-2xl font-bold">{t('firebaseMissingTitle')}</h1>
      <p className="mt-2 text-slate-600 dark:text-slate-300">{t('firebaseMissingText')}</p>
    </div>
  )
}

export default function App() {
  const lang = useAppStore((s) => s.lang)
  const theme = useAppStore((s) => s.theme)
  const setUser = useAppStore((s) => s.setUser)
  const setAuthReady = useAppStore((s) => s.setAuthReady)
  const setShop = useAppStore((s) => s.setShop)
  const setShopLoaded = useAppStore((s) => s.setShopLoaded)
  const setShopError = useAppStore((s) => s.setShopError)
  const setLang = useAppStore((s) => s.setLang)
  const setTheme = useAppStore((s) => s.setTheme)
  const setVoiceReplies = useAppStore((s) => s.setVoiceReplies)
  const user = useAppStore((s) => s.user)
  const shop = useAppStore((s) => s.shop)
  const shopLanguage = shop?.language
  const shopTheme = shop?.theme
  const shopVoice = shop?.voiceReplies

  /* ---------------- direction + font ---------------- */
  useEffect(() => {
    const root = document.documentElement
    root.lang = lang
    root.dir = lang === 'ur' ? 'rtl' : 'ltr'
    root.classList.toggle('lang-ur', lang === 'ur')
    root.classList.toggle('lang-en', lang === 'en')
  }, [lang])

  /* ---------------- theme (system default, live) ---------------- */
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches)
      document.documentElement.classList.toggle('dark', dark)
      document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
      const meta = document.querySelector('meta[name="theme-color"]')
      if (meta) meta.setAttribute('content', dark ? '#0f172a' : '#16a34a')
    }
    apply()
    if (theme !== 'system') return
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])

  /* ---------------- auth session ---------------- */
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true)
      return
    }
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser)
      setAuthReady(true)
      if (!nextUser) {
        setShop(null)
        setShopLoaded(true)
      }
    })
    return unsubscribe
  }, [setUser, setAuthReady, setShop, setShopLoaded])

  /* ---------------- live shop profile ---------------- */
  useEffect(() => {
    if (!user) return
    setShopLoaded(false)
    const unsubscribe = subscribeShop(
      user.uid,
      (nextShop) => {
        setShop(nextShop)
        setShopLoaded(true)
      },
      (error) => {
        setShopError(error.message)
        setShopLoaded(true)
      },
    )
    return unsubscribe
  }, [user, setShop, setShopLoaded, setShopError])

  /* ---------------- shop preferences win on first load ---------------- */
  useEffect(() => {
    if (shopLanguage && shopLanguage !== lang) setLang(shopLanguage)
  }, [shopLanguage, lang, setLang])

  useEffect(() => {
    if (shopTheme && shopTheme !== theme) setTheme(shopTheme)
  }, [shopTheme, theme, setTheme])

  useEffect(() => {
    if (typeof shopVoice === 'boolean') setVoiceReplies(shopVoice)
  }, [shopVoice, setVoiceReplies])

  if (!isFirebaseConfigured) return <MissingConfig />

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/onboarding"
          element={
            <RequireUser>
              <Onboarding />
            </RequireUser>
          }
        />
        <Route
          element={
            <RequireSession>
              <Layout />
            </RequireSession>
          }
        >
          <Route path="/" element={<Home />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/customers/:customerId" element={<CustomerDetail />} />
          <Route path="/products" element={<Products />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/reminders" element={<RemindersDue />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
