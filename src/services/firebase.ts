/**
 * Firebase bootstrap.
 *
 * The Firebase web config is *public* by design (it identifies the project, it
 * does not authorise anything). The Gemini API key is never used here: the app
 * calls Gemini through Firebase AI Logic, which is configured in the console.
 */
import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check'
import { getAI, GoogleAIBackend, type AI } from 'firebase/ai'
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore'

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

/**
 * True when real config was supplied. The app shows a friendly setup screen
 * instead of crashing when the developer has not created `.env` yet.
 */
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
)

/**
 * Sanity-checks the public web config at startup so a copy/paste mistake is
 * visible on the login screen instead of a generic error.
 */
export const firebaseConfigIssues: string[] = (() => {
  const issues: string[] = []
  const { apiKey, projectId, appId, authDomain } = firebaseConfig

  if (!apiKey) issues.push('VITE_FIREBASE_API_KEY is empty.')
  else if (!/^AIza[0-9A-Za-z_-]{30,}$/.test(apiKey))
    issues.push('VITE_FIREBASE_API_KEY does not look like a Firebase web API key (should start with "AIza").')

  if (!projectId) issues.push('VITE_FIREBASE_PROJECT_ID is empty.')
  if (!appId) issues.push('VITE_FIREBASE_APP_ID is empty.')
  else if (!appId.includes(':web:'))
    issues.push('VITE_FIREBASE_APP_ID is not a Web app id (it must contain ":web:").')

  if (authDomain && projectId && !authDomain.startsWith(`${projectId}.`))
    issues.push(`VITE_FIREBASE_AUTH_DOMAIN does not match project "${projectId}".`)

  return issues
})()

export const app: FirebaseApp = initializeApp(firebaseConfig)
export const auth: Auth = getAuth(app)

/**
 * App Check is required by Firebase AI Logic (enforced since Nov 2026). The
 * reCAPTCHA v3 site key is public; leaving it empty skips App Check entirely.
 *
 * On localhost reCAPTCHA cannot attest, so App Check uses a debug token. The
 * token is kept stable in localStorage (or pinned with VITE_APP_CHECK_DEBUG_TOKEN)
 * so it only has to be registered in Firebase Console once: App Check → Apps →
 * (web app) → Manage debug tokens.
 */
function resolveAppCheckDebugToken(): string {
  const fromEnv = import.meta.env.VITE_APP_CHECK_DEBUG_TOKEN?.trim()
  if (fromEnv) return fromEnv

  const key = 'dukaan.appCheckDebugToken'
  try {
    const stored = localStorage.getItem(key)
    if (stored) return stored
    const created = crypto.randomUUID()
    localStorage.setItem(key, created)
    return created
  } catch {
    return crypto.randomUUID()
  }
}

const appCheckSiteKey = import.meta.env.VITE_APP_CHECK_SITE_KEY
/**
 * reCAPTCHA v3 can only issue a token for a domain registered on the reCAPTCHA
 * key, and `localhost` is not one of them. So on a loopback origin App Check
 * must run with a debug token instead of the provider — in development *and* in
 * a local `vite preview` / production build, where `import.meta.env.DEV` is
 * false. Missing this made AI Logic answer 401 "App Check token is invalid".
 */
function isLoopbackHost(): boolean {
  if (typeof window === 'undefined') return false
  const host = window.location.hostname.toLowerCase()
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]'
}

function useAppCheckDebugToken(): boolean {
  return import.meta.env.DEV || isLoopbackHost()
}

if (appCheckSiteKey && typeof window !== 'undefined') {
  if (useAppCheckDebugToken()) {
    const debugToken = resolveAppCheckDebugToken()
    ;(self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
      debugToken
    // Deliberately logged every run: this exact UUID must exist in
    // Firebase Console → App Check → (web app) → Manage debug tokens,
    // otherwise AI Logic answers 401 "App Check token is invalid".
    console.info(
      `[App Check] localhost debug token: ${debugToken}\n` +
        'Register it once in Firebase Console → App Check → Apps → (web app) → Manage debug tokens.',
    )
  }
  initializeAppCheck(app, {
    provider: new ReCaptchaV3Provider(appCheckSiteKey),
    isTokenAutoRefreshEnabled: true,
  })
}

/**
 * Gemini Developer API backend through Firebase AI Logic.
 * The Gemini API key stays inside the Firebase project — nothing secret here.
 */
export const ai: AI = getAI(app, { backend: new GoogleAIBackend() })

/**
 * Firestore with offline persistence enabled, so entries created without
 * internet are queued and synced when the connection returns.
 */
export const db: Firestore = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})
