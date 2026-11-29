/**
 * `useI18n` returns a `t` function bound to the active language plus `dir`
 * helpers, so components never touch the dictionaries directly.
 */
import { useCallback } from 'react'
import { isRtl, translate, type TKey } from '../i18n'
import { useAppStore } from '../store/useAppStore'

export interface I18n {
  t: (key: TKey) => string
  lang: 'ur' | 'en'
  rtl: boolean
  /** Urdu digits/Latin digits are both fine; this picks the matching font class. */
  fontClass: string
}

export function useI18n(): I18n {
  const lang = useAppStore((s) => s.lang)
  const t = useCallback((key: TKey) => translate(lang, key), [lang])
  return {
    t,
    lang,
    rtl: isRtl(lang),
    fontClass: lang === 'ur' ? 'font-urdu' : 'font-sans',
  }
}
