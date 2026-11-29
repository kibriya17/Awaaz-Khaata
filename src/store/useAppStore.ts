/**
 * Global app state (Zustand).
 *
 * Holds the auth session, the shop profile and the UI preferences that must be
 * available before Firestore finishes loading (language + theme). Preferences
 * are mirrored to localStorage so the very first paint already has the right
 * direction and colours.
 */
import { create } from 'zustand'
import type { User } from 'firebase/auth'
import type { Lang, Shop, Theme } from '../types'

const LANG_KEY = 'dukaan.lang'
const THEME_KEY = 'dukaan.theme'
const VOICE_KEY = 'dukaan.voiceReplies'

function readLang(): Lang {
  if (typeof localStorage === 'undefined') return 'ur'
  return localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ur'
}

function readTheme(): Theme {
  if (typeof localStorage === 'undefined') return 'system'
  const stored = localStorage.getItem(THEME_KEY)
  return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system'
}

function readVoiceReplies(): boolean {
  if (typeof localStorage === 'undefined') return true
  return localStorage.getItem(VOICE_KEY) !== 'off'
}

interface AppState {
  // session
  user: User | null
  authReady: boolean
  shop: Shop | null
  shopLoaded: boolean
  shopError: string | null

  // preferences
  lang: Lang
  theme: Theme
  voiceReplies: boolean

  setUser: (user: User | null) => void
  setAuthReady: (ready: boolean) => void
  setShop: (shop: Shop | null) => void
  setShopLoaded: (loaded: boolean) => void
  setShopError: (message: string | null) => void
  setLang: (lang: Lang) => void
  setTheme: (theme: Theme) => void
  setVoiceReplies: (enabled: boolean) => void
  reset: () => void
}

export const useAppStore = create<AppState>((set) => ({
  user: null,
  authReady: false,
  shop: null,
  shopLoaded: false,
  shopError: null,

  lang: readLang(),
  theme: readTheme(),
  voiceReplies: readVoiceReplies(),

  setUser: (user) => set({ user }),
  setAuthReady: (authReady) => set({ authReady }),
  setShop: (shop) => set({ shop }),
  setShopLoaded: (shopLoaded) => set({ shopLoaded }),
  setShopError: (shopError) => set({ shopError }),
  setLang: (lang) => {
    localStorage.setItem(LANG_KEY, lang)
    set({ lang })
  },
  setTheme: (theme) => {
    localStorage.setItem(THEME_KEY, theme)
    set({ theme })
  },
  setVoiceReplies: (voiceReplies) => {
    localStorage.setItem(VOICE_KEY, voiceReplies ? 'on' : 'off')
    set({ voiceReplies })
  },
  reset: () =>
    set({ user: null, shop: null, shopLoaded: false, shopError: null, authReady: true }),
}))

/** Convenience selector: the current UI language. */
export const useLang = (): Lang => useAppStore((s) => s.lang)
