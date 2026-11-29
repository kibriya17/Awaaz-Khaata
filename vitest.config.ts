import { defineConfig } from 'vitest/config'

/**
 * Unit tests cover the pure layers (fuzzy matching, phone normalisation,
 * reply parsing, report maths, fixtures). Firestore/Gemini flows are verified
 * manually against a Firebase project — see the README testing checklist.
 */
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
