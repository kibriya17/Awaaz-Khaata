/**
 * Tiny \"is the AI reachable?\" probe used by Settings. It intentionally avoids
 * tools and shop data so a failure points only at the provider, its key, App
 * Check or the model configuration.
 */
import { getGenerativeModel } from 'firebase/ai'
import { ai } from '../services/firebase'
import { chatWithTools } from './groq'
import { GEMINI_MODEL, GROQ_MODEL, isGroqConfigured } from './config'

export interface AiHealth {
  ok: boolean
  message: string
  model: string
}

export async function checkAi(): Promise<AiHealth> {
  if (isGroqConfigured) {
    const startedAt = performance.now()
    try {
      const answer = await chatWithTools(
        [{ role: 'user', content: 'Reply with the single word: OK' }],
        [],
        20_000,
      )
      const ms = Math.round(performance.now() - startedAt)
      return { ok: true, message: `${answer.content.slice(0, 120) || 'OK'} · Groq · ${ms}ms`, model: GROQ_MODEL }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return { ok: false, message: message.slice(0, 500), model: GROQ_MODEL }
    }
  }

  try {
    const model = getGenerativeModel(ai, { model: GEMINI_MODEL })
    const result = await model.generateContent('Reply with the single word: OK')
    const text = result.response.text().trim()
    return { ok: true, message: text.slice(0, 200) || 'OK', model: GEMINI_MODEL }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { ok: false, message: message.slice(0, 500), model: GEMINI_MODEL }
  }
}
