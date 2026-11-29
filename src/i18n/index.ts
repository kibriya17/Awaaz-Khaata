/**
 * Tiny i18n helper.
 * - `ur` is the source of truth for the key set (default language, RTL).
 * - `t(key)` is created per language and returns the string for that key.
 */
import { ur } from './ur'
import { en } from './en'
import type { Lang } from '../types'

export type TKey = keyof typeof ur

const dictionaries: Record<Lang, typeof ur> = { ur, en }

export function translate(lang: Lang, key: TKey): string {
  return dictionaries[lang][key] ?? ur[key] ?? key
}

export function isRtl(lang: Lang): boolean {
  return lang === 'ur'
}

export { ur, en }
