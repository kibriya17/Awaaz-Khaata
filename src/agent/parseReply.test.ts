import { describe, expect, it } from 'vitest'
import { parseAgentReply } from './parseReply'

describe('parseAgentReply', () => {
  it('splits the two labelled lines', () => {
    const parsed = parseAgentReply(
      'TRANSCRIPT: Aslam ne 2 kilo cheeni li\nREPLY: تصدیق کر کے Save دبائیں۔',
    )
    expect(parsed.transcript).toBe('Aslam ne 2 kilo cheeni li')
    expect(parsed.reply).toBe('تصدیق کر کے Save دبائیں۔')
  })

  it('keeps multi-line replies', () => {
    const parsed = parseAgentReply('TRANSCRIPT: Salam\nREPLY: پہلی سطر\nدوسری سطر')
    expect(parsed.reply).toContain('دوسری سطر')
  })

  it('falls back to raw text when labels are missing', () => {
    expect(parseAgentReply('سمجھ نہیں آیا')).toEqual({
      transcript: '',
      reply: 'سمجھ نہیں آیا',
    })
  })

  it('handles empty input', () => {
    expect(parseAgentReply('')).toEqual({ transcript: '', reply: '' })
  })
})
