/**
 * Fuzzy matching that tolerates Urdu script and Roman Urdu spelling variants.
 *
 * "cheeni" / "chini" / "چینی" all normalise close enough to match, which is what
 * both the customer search box and the Gemini tools use to resolve names.
 */

/** Urdu -> Latin letter groups used for cross-script comparison. */
const URDU_MAP: Record<string, string> = {
  ا: 'a', آ: 'a', أ: 'a', إ: 'a',
  ب: 'b', پ: 'p', ت: 't', ٹ: 't', ث: 's',
  ج: 'j', چ: 'ch', ح: 'h', خ: 'kh',
  د: 'd', ڈ: 'd', ذ: 'z', ر: 'r', ڑ: 'r', ز: 'z', ژ: 'zh',
  س: 's', ش: 'sh', ص: 's', ض: 'z', ط: 't', ظ: 'z', ع: 'a', غ: 'gh',
  ف: 'f', ق: 'q', ک: 'k', گ: 'g', ل: 'l', م: 'm', ن: 'n', ں: 'n',
  و: 'u', ہ: 'h', ھ: 'h', ء: '', ی: 'i', ے: 'i', ئ: 'i',
  ' ': ' ',
}

export function normalizeText(input: string): string {
  let text = (input ?? '').toLowerCase().trim()
  if (!text) return ''

  text = text
    .split('')
    .map((char) => (char in URDU_MAP ? URDU_MAP[char] : char))
    .join('')

  return (
    text
      // Roman Urdu spelling variants: cheeni -> chini, doodh -> dudh
      .replace(/ee/g, 'i')
      .replace(/oo/g, 'u')
      .replace(/aa/g, 'a')
      .replace(/([a-z])\1+/g, '$1')
      // drop punctuation and diacritics
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[^a-z0-9\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  )
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length

  let previous = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost)
    }
    previous = current
  }
  return previous[b.length]
}

/** 0..1 similarity between two raw strings. */
export function similarity(a: string, b: string): number {
  const left = normalizeText(a)
  const right = normalizeText(b)
  if (!left || !right) return 0
  if (left === right) return 1
  if (left.startsWith(right) || right.startsWith(left)) return 0.92
  if (left.includes(right) || right.includes(left)) return 0.85

  const distance = levenshtein(left, right)
  return Math.max(0, 1 - distance / Math.max(left.length, right.length))
}

export interface RankedMatch<T> {
  item: T
  score: number
}

/** Best score of a query against several candidate strings (name + nickname + aliases). */
export function scoreAgainst(query: string, candidates: string[]): number {
  return candidates.reduce((best, candidate) => Math.max(best, similarity(query, candidate)), 0)
}

/** Ranks items by their best field match. Items below `minScore` are dropped. */
export function rankMatches<T>(
  query: string,
  items: T[],
  getFields: (item: T) => string[],
  minScore = 0.55,
): RankedMatch<T>[] {
  return items
    .map((item) => ({ item, score: scoreAgainst(query, getFields(item)) }))
    .filter((entry) => entry.score >= minScore)
    .sort((a, b) => b.score - a.score)
}
