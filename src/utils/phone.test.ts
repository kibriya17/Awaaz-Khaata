import { describe, expect, it } from 'vitest'
import { formatPhone, maskPhone, normalizePhone, whatsappNumber } from './phone'

describe('phone helpers', () => {
  it('normalises the ways shopkeepers type numbers', () => {
    expect(normalizePhone('0300 1234567')).toBe('+923001234567')
    expect(normalizePhone('03001234567')).toBe('+923001234567')
    expect(normalizePhone('+92 300 1234567')).toBe('+923001234567')
    expect(normalizePhone('0092 300 1234567')).toBe('+923001234567')
    expect(normalizePhone('3001234567')).toBe('+923001234567')
  })

  it('rejects garbage', () => {
    expect(normalizePhone('12345')).toBeNull()
    expect(normalizePhone('')).toBeNull()
  })

  it('formats and masks for display', () => {
    expect(formatPhone('+923001234567')).toBe('+92 300 1234567')
    expect(maskPhone('+923001234567')).toBe('+92 300 *** 567')
  })

  it('strips punctuation for wa.me links', () => {
    expect(whatsappNumber('+92 300 1234567')).toBe('923001234567')
  })
})
