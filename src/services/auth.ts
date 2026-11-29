/**
 * Thin wrappers around Firebase Auth so pages stay declarative and every
 * Firebase error code maps to a friendly Urdu/English message key.
 */
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth'
import { auth } from './firebase'
import type { TKey } from '../i18n'

interface FirebaseLikeError {
  code?: string
}

/** Raw Firebase code (e.g. `auth/operation-not-allowed`) for diagnostics. */
export function authErrorCode(error: unknown): string | null {
  const code = (error as FirebaseLikeError)?.code
  return typeof code === 'string' && code ? code : null
}

export function authErrorKey(error: unknown): TKey {
  const code = authErrorCode(error) ?? ''
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return 'errInvalidCredentials'
    case 'auth/email-already-in-use':
      return 'errEmailInUse'
    case 'auth/weak-password':
      return 'errWeakPassword'
    case 'auth/network-request-failed':
      return 'errNetwork'
    case 'auth/too-many-requests':
      return 'errTooMany'
    case 'auth/operation-not-allowed':
      return 'errProviderDisabled'
    case 'auth/admin-restricted-operation':
      return 'errSignupDisabled'
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid':
    case 'auth/configuration-not-found':
    case 'auth/project-not-found':
    case 'auth/invalid-app-id':
      return 'errConfig'
    case 'auth/unauthorized-domain':
    case 'auth/app-not-authorized':
      return 'errDomain'
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return 'errCancelled'
    case 'auth/popup-blocked':
      return 'errPopupBlocked'
    case 'auth/account-exists-with-different-credential':
      return 'errAccountExists'
    default:
      return 'errGeneric'
  }
}

export async function signIn(email: string, password: string): Promise<User> {
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password)
  return credential.user
}

export async function signUp(email: string, password: string): Promise<User> {
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password)
  return credential.user
}

/**
 * Google popup sign-in. A brand-new Google user has no shop document yet, so
 * onboarding still asks for the shop/owner name exactly once; later logins go
 * straight to the dashboard.
 */
export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  const credential = await signInWithPopup(auth, provider)
  return credential.user
}

export async function signOutNow(): Promise<void> {
  await signOut(auth)
}

/** Demo account for judges; configured from `.env` so no password ships in code. */
export function demoCredentials(): { email: string; password: string } | null {
  const email = import.meta.env.VITE_DEMO_EMAIL?.trim()
  const password = import.meta.env.VITE_DEMO_PASSWORD
  if (!email || !password) return null
  return { email, password }
}
