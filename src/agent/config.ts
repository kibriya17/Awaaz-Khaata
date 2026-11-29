/**
 * Agent configuration.
 *
 * The Gemini model name lives here and nowhere else. It can be overridden with
 * VITE_GEMINI_MODEL if your Firebase project's AI Logic supports a different
 * Flash model (see README).
 */
export const GEMINI_MODEL = import.meta.env.VITE_GEMINI_MODEL?.trim() || 'gemini-3.8-flash'

/** Hard cap for a single voice command. */
export const MAX_RECORDING_MS = 30_000

/**
 * Maximum tool-call round trips per command. Every round resends the whole
 * conversation (including the recorded audio), so keep this small: a normal
 * command needs two — lookup, then draft.
 */
export const MAX_TOOL_ROUNDS = 3

/**
 * Total budget for one voice command. The Gemini SDK waits 180s by default,
 * which is far too long for a shop counter; each request gets only the time
 * left in this budget.
 */
export const AGENT_TIMEOUT_MS = 75_000

/** Gemini temperature: low, because this is bookkeeping, not storytelling. */
export const AGENT_TEMPERATURE = 0.2

/**
 * Groq (free tier) is used when a key is present. It answers the same 15 tools
 * as the Gemini path, but Whisper transcribes the recording first, so every
 * request is text — no audio upload at all.
 * Free plan: 30 req/min, 1,000 req/day, 200k tokens/day per chat model and
 * 2,000 Whisper requests/day. No credit card required.
 */
export const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY?.trim() ?? ''
export const GROQ_BASE_URL = 'https://api.groq.com/openai/v1'
export const GROQ_MODEL = import.meta.env.VITE_GROQ_MODEL?.trim() || 'openai/gpt-oss-120b'
// `whisper-large-v3` (not `-turbo`) is noticeably more accurate on Urdu speech,
// which matters more than the small latency gain of the turbo model here.
export const GROQ_STT_MODEL = import.meta.env.VITE_GROQ_STT_MODEL?.trim() || 'whisper-large-v3'

/** True when the Groq key was supplied; otherwise Firebase AI Logic is used. */
export const isGroqConfigured = Boolean(GROQ_API_KEY)
