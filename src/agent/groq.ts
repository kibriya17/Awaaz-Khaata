/**
 * Groq provider — the free, no-credit-card alternative to Firebase AI Logic.
 *
 * It is used when `VITE_GROQ_API_KEY` is set (see `config.ts`); otherwise the
 * app keeps using Firebase AI Logic. Two calls make a voice command work:
 *
 * 1. `transcribeAudio` — Whisper turns the recorded webm/ogg/mp4 into text
 *    (Urdu script for Urdu speech), so no audio is sent to the LLM.
 * 2. `chatWithTools` — an OpenAI-compatible function-calling chat with the same
 *    15 tool declarations the Gemini path uses.
 *
 * Free plan limits (Nov 2026): 30 requests/min, 1,000 requests/day and
 * 200,000 tokens/day per model, plus 2,000 Whisper requests/day.
 *
 * Note: a Vite `VITE_*` value is inlined into the browser bundle, so this key is
 * visible to anyone who opens devtools. Fine for a hackathon demo, not for a
 * public production app — put the call behind a server/Cloud Function then.
 */
import type { FunctionDeclaration } from 'firebase/ai'
import type { Lang } from '../types'
import { GROQ_API_KEY, GROQ_BASE_URL, GROQ_MODEL, GROQ_STT_MODEL } from './config'

/** An OpenAI-style chat message; kept loose because the SDK shape varies. */
export type GroqMessage = Record<string, unknown>

export interface GroqToolCall {
  id: string
  name: string
  args: Record<string, unknown>
}

export interface GroqChatResult {
  content: string
  /** The assistant message exactly as returned, so it can be echoed back. */
  raw: Record<string, unknown>
  calls: GroqToolCall[]
}

/** Error that keeps the HTTP status so the UI can explain it. */
export class GroqError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
    this.name = 'GroqError'
  }
}

function headers(json: boolean): Record<string, string> {
  const result: Record<string, string> = { Authorization: `Bearer ${GROQ_API_KEY}` }
  if (json) result['Content-Type'] = 'application/json'
  return result
}

/** One fetch with a hard timeout, turning HTTP errors into readable messages. */
async function request(path: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(
    () => controller.abort(new DOMException('Timeout has expired.', 'AbortError')),
    Math.max(timeoutMs, 1_000),
  )
  try {
    const response = await fetch(`${GROQ_BASE_URL}${path}`, { ...init, signal: controller.signal })
    if (!response.ok) {
      const text = await response.text().catch(() => '')
      const detail = (() => {
        try {
          const json = JSON.parse(text) as { error?: { message?: string } }
          return json.error?.message ?? text
        } catch {
          return text
        }
      })()
      throw new GroqError(`Groq ${response.status}: ${detail || response.statusText}`.slice(0, 400), response.status)
    }
    return response
  } finally {
    clearTimeout(timer)
  }
}

/** Urdu/Arabic-Indic digits → ASCII so quantities parse the same way everywhere. */
function toAsciiDigits(text: string): string {
  return text.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (digit) => {
    const code = digit.charCodeAt(0)
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660)
  })
}

/**
 * Speech → text. Whisper accepts the browser's recording formats directly.
 *
 * `vocabulary` is passed as Whisper's `prompt` — a short list of the shop's
 * customer/product names plus the words the shopkeeper actually uses. Whisper
 * conditions the decode on that text, which is the single biggest accuracy win
 * for names ("Aslam", "cheeni", "doodh") and for Roman spellings.
 */
export async function transcribeAudio(
  blob: Blob,
  lang: Lang,
  timeoutMs: number,
  vocabulary = '',
): Promise<string> {
  const type = blob.type.toLowerCase()
  const extension = type.includes('mp4') ? 'mp4' : type.includes('ogg') ? 'ogg' : 'webm'
  const form = new FormData()
  form.append('file', blob, `voice.${extension}`)
  form.append('model', GROQ_STT_MODEL)
  form.append('language', lang === 'ur' ? 'ur' : 'en')
  form.append('response_format', 'json')
  form.append('temperature', '0')
  if (vocabulary.trim()) form.append('prompt', vocabulary.trim().slice(0, 800))

  // FormData must not set Content-Type: the browser adds the multipart boundary.
  const response = await request(
    '/audio/transcriptions',
    { method: 'POST', headers: headers(false), body: form },
    timeoutMs,
  )
  const json = (await response.json()) as { text?: string }
  return toAsciiDigits((json.text ?? '').trim())
}

/* -------------------------------------------------------------------------- */
/* tools: Gemini declarations → OpenAI JSON schema                             */
/* -------------------------------------------------------------------------- */

const TYPE_MAP: Record<string, string> = {
  OBJECT: 'object',
  STRING: 'string',
  NUMBER: 'number',
  INTEGER: 'integer',
  BOOLEAN: 'boolean',
  ARRAY: 'array',
}

/**
 * Gemini's `Schema` helpers emit uppercase type names; OpenAI expects lowercase
 * JSON Schema. Converting keeps a single source of truth for the 15 tools.
 */
function toJsonSchema(schema: unknown): unknown {
  if (!schema || typeof schema !== 'object') return schema
  const source = schema as Record<string, unknown>
  const result: Record<string, unknown> = {}

  for (const [key, value] of Object.entries(source)) {
    if (value === undefined) continue
    if (key === 'type' && typeof value === 'string') {
      result.type = TYPE_MAP[value.toUpperCase()] ?? value.toLowerCase()
    } else if (key === 'properties' && value && typeof value === 'object') {
      result.properties = Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([name, child]) => [name, toJsonSchema(child)]),
      )
    } else if (key === 'items') {
      result.items = toJsonSchema(value)
    } else if (key !== 'propertyOrdering') {
      result[key] = value
    }
  }

  return result
}

export function toGroqTools(declarations: FunctionDeclaration[]): GroqMessage[] {
  return declarations.map((declaration) => ({
    type: 'function',
    function: {
      name: declaration.name,
      description: declaration.description,
      parameters: toJsonSchema(declaration.parameters) ?? { type: 'object', properties: {} },
    },
  }))
}

/* -------------------------------------------------------------------------- */
/* chat                                                                       */
/* -------------------------------------------------------------------------- */

function parseArguments(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'string' || !raw.trim()) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** One function-calling round trip. */
export async function chatWithTools(
  messages: GroqMessage[],
  tools: GroqMessage[],
  timeoutMs: number,
): Promise<GroqChatResult> {
  const body: Record<string, unknown> = {
    model: GROQ_MODEL,
    messages,
    temperature: 0.2,
    // gpt-oss writes hidden reasoning tokens into the same budget; 1024 was not
    // enough for a tool call on a long command.
    max_completion_tokens: 2048,
  }
  // Low effort still picks the right tool but leaves room inside the free
  // plan's 8k tokens/minute for the answer itself.
  if (GROQ_MODEL.startsWith('openai/gpt-oss')) body.reasoning_effort = 'low'
  if (tools.length) {
    body.tools = tools
    body.tool_choice = 'auto'
  }

  const response = await request(
    '/chat/completions',
    { method: 'POST', headers: headers(true), body: JSON.stringify(body) },
    timeoutMs,
  )
  const json = (await response.json()) as {
    choices?: { message?: Record<string, unknown> }[]
  }
  const raw = json.choices?.[0]?.message ?? {}
  const rawCalls = Array.isArray(raw.tool_calls) ? (raw.tool_calls as Record<string, unknown>[]) : []

  const calls: GroqToolCall[] = rawCalls.map((call, index) => {
    const fn = (call.function ?? {}) as { name?: string; arguments?: unknown }
    return {
      id: String(call.id ?? `call_${index}`),
      name: String(fn.name ?? ''),
      args: parseArguments(fn.arguments),
    }
  })

  return {
    content: typeof raw.content === 'string' ? raw.content : '',
    raw,
    calls,
  }
}
