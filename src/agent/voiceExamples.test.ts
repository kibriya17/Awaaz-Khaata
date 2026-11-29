import { describe, expect, it } from 'vitest'
import { VOICE_EXAMPLES } from './voiceExamples'

/**
 * These fixtures are the manual QA script for the voice agent (see README).
 * The test keeps them complete and free of duplicates.
 */
describe('voice examples', () => {
  it('covers every command from the product spec', () => {
    expect(VOICE_EXAMPLES.length).toBeGreaterThanOrEqual(10)
    const commands = VOICE_EXAMPLES.map((example) => example.command)
    expect(commands).toContain('Aslam bhai ne 2 kilo cheeni aur ek litre doodh liya, udhaar likh do')
    expect(commands).toContain('Bilal ne 1500 rupay jama karwaye')
    expect(commands).toContain('Naya customer banao, Hamza, number 0300 1234567')
  })

  it('has unique ids and at least one expected tool each', () => {
    const ids = new Set(VOICE_EXAMPLES.map((example) => example.id))
    expect(ids.size).toBe(VOICE_EXAMPLES.length)
    for (const example of VOICE_EXAMPLES) {
      expect(example.expectedTools.length).toBeGreaterThan(0)
      expect(example.expected.length).toBeGreaterThan(0)
    }
  })

  it('never expects a write tool — only drafts', () => {
    const writeTools = ['save_credit', 'save_payment', 'create_customer']
    for (const example of VOICE_EXAMPLES) {
      for (const tool of example.expectedTools) {
        expect(writeTools).not.toContain(tool)
      }
    }
  })
})
