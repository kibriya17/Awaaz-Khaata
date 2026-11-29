import { describe, expect, it } from 'vitest'
import { normalizeText, rankMatches, similarity } from './fuzzyMatch'

describe('fuzzyMatch', () => {
  it('collapses Roman Urdu spelling variants', () => {
    expect(normalizeText('cheeni')).toBe(normalizeText('chini'))
    expect(similarity('cheeni', 'chini')).toBeGreaterThan(0.9)
  })

  it('matches Urdu script against Roman Urdu', () => {
    expect(similarity('چینی', 'cheeni')).toBeGreaterThan(0.6)
    expect(similarity('دودھ', 'doodh')).toBeGreaterThan(0.6)
  })

  it('keeps different names apart', () => {
    expect(similarity('aslam', 'bilal')).toBeLessThan(0.5)
  })

  it('ranks the intended product above unrelated ones', () => {
    const products = [
      { name: 'چینی', aliases: ['cheeni', 'sugar'] },
      { name: 'چاول', aliases: ['chawal', 'rice'] },
    ]
    const ranked = rankMatches('chini', products, (product) => [product.name, ...product.aliases])
    expect(ranked[0]?.item.name).toBe('چینی')
  })
})
