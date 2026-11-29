/**
 * The agent loop.
 *
 * 1. Turn the input into text: typed text as-is, or a recording transcribed by
 *    Whisper (Groq) or sent to Gemini as audio.
 * 2. Send text + system prompt + compact shop context with function calling.
 * 3. Execute the tools Gemini/Groq asks for. READ tools run immediately; DRAFT
 *    tools only produce a draft for the confirmation card.
 * 4. Feed the tool results back so the model can answer, and stop as soon as a
 *    draft/clarification exists — the shopkeeper decides what happens next.
 *
 * Two providers exist because Firebase AI Logic's Gemini free tier is only 20
 * requests per day, which a demo burns in minutes:
 *   - Groq  (VITE_GROQ_API_KEY set)  → Whisper + gpt-oss-120b, ~1,000 req/day.
 *   - Gemini via Firebase AI Logic    → the default when no Groq key is set.
 */
import { getGenerativeModel, ThinkingLevel } from 'firebase/ai'
import type { FunctionCall, GenerateContentResult, Part } from 'firebase/ai'
import { ai } from '../services/firebase'
import { toWavBase64 } from './audio'
import {
  AGENT_TEMPERATURE,
  AGENT_TIMEOUT_MS,
  GEMINI_MODEL,
  MAX_TOOL_ROUNDS,
  isGroqConfigured,
} from './config'
import { chatWithTools, toGroqTools, transcribeAudio, type GroqMessage } from './groq'
import { parseAgentReply } from './parseReply'
import { buildSystemPrompt, buildTranscriptionHint } from './systemPrompt'
import { executeTool } from './toolHandlers'
import { functionDeclarations } from './tools'
import type { AgentContext, AgentRunResult } from './types'

export interface RunAgentParams {
  context: AgentContext
  text?: string
  /** Raw MediaRecorder output (webm / ogg / mp4); converted only when needed. */
  audioBlob?: Blob
}

function emptyResult(transcript = ''): AgentRunResult {
  return {
    reply: '',
    transcript,
    draft: null,
    clarification: null,
    navigation: null,
  }
}

/** Writes the model's wording into the result (TRANSCRIPT / REPLY lines). */
function applyText(result: AgentRunResult, raw: string): void {
  const parsed = parseAgentReply(raw)
  if (parsed.transcript) result.transcript = parsed.transcript
  if (parsed.reply) result.reply = parsed.reply
}

function timeoutError(): Error {
  return new Error(`AI request timed out after ${AGENT_TIMEOUT_MS / 1000}s`)
}

/* -------------------------------------------------------------------------- */
/* Groq                                                                       */
/* -------------------------------------------------------------------------- */

async function runGroqAgent(params: RunAgentParams): Promise<AgentRunResult> {
  const deadline = Date.now() + AGENT_TIMEOUT_MS
  const remaining = () => deadline - Date.now()

  let transcript = params.text?.trim() ?? ''
  if (!transcript && params.audioBlob) {
    // Whisper needs a few seconds even on a fast connection; keep it inside the
    // command budget so the LLM still has time to plan a draft.
    const budget = Math.min(remaining() - 8_000, 45_000)
    if (budget < 3_000) throw timeoutError()
    transcript = await transcribeAudio(
      params.audioBlob,
      params.context.lang,
      budget,
      buildTranscriptionHint(params.context),
    )
  }
  if (!transcript) throw new Error('empty_transcript')

  const result = emptyResult(transcript)
  const messages: GroqMessage[] = [
    { role: 'system', content: buildSystemPrompt(params.context) },
    { role: 'user', content: transcript },
  ]
  const tools = toGroqTools(functionDeclarations)

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    if (remaining() < 4_000) throw timeoutError()
    const answer = await chatWithTools(messages, tools, remaining())

    if (!answer.calls.length) {
      applyText(result, answer.content)
      return result
    }

    messages.push({
      role: 'assistant',
      content: answer.content || null,
      tool_calls: answer.raw.tool_calls,
    })

    let producedUi = false
    for (const call of answer.calls) {
      const outcome = await executeTool(call.name, call.args, params.context)

      if (outcome.draft && !result.draft) result.draft = outcome.draft
      if (outcome.clarification && !result.clarification) result.clarification = outcome.clarification
      if (outcome.navigation && !result.navigation) result.navigation = outcome.navigation
      if (outcome.draft || outcome.clarification) producedUi = true

      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(outcome.result),
      })
    }

    // A draft or clarification ends the turn: the shopkeeper must decide.
    if (producedUi) {
      applyText(result, answer.content)
      return result
    }
  }

  return result
}

/* -------------------------------------------------------------------------- */
/* Gemini (Firebase AI Logic)                                                 */
/* -------------------------------------------------------------------------- */

function readFunctionCalls(result: GenerateContentResult): FunctionCall[] {
  try {
    return result.response.functionCalls() ?? []
  } catch {
    return []
  }
}

function safeText(result: GenerateContentResult): string {
  try {
    return result.response.text().trim()
  } catch {
    // .text() throws when the candidate was blocked or contains no text part.
    return ''
  }
}

async function runGeminiAgent(params: RunAgentParams): Promise<AgentRunResult> {
  const deadline = Date.now() + AGENT_TIMEOUT_MS

  /**
   * One Gemini request, capped by whatever is left of the command budget, so a
   * stalled tool round can never leave the sheet spinning forever.
   */
  const ask = (chat: ReturnType<ReturnType<typeof getGenerativeModel>['startChat']>, input: Part[]) => {
    const remaining = deadline - Date.now()
    if (remaining < 4_000) return Promise.reject(timeoutError())
    return chat.sendMessage(input, { timeout: remaining })
  }

  /**
   * Speed beats depth here: this is bookkeeping through 15 narrow tools, not
   * analysis, yet Gemini 3 models think before answering by default — with a
   * 30 s recording that easily blew past the command budget. Gemini 2.5 models
   * do not accept thinking levels at all (they use a token budget instead).
   */
  const thinking = GEMINI_MODEL.startsWith('gemini-2.5')
    ? undefined
    : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }

  const model = getGenerativeModel(ai, {
    model: GEMINI_MODEL,
    systemInstruction: buildSystemPrompt(params.context),
    tools: [{ functionDeclarations }],
    generationConfig: {
      temperature: AGENT_TEMPERATURE,
      maxOutputTokens: 1024,
      ...thinking,
    },
  })

  const chat = model.startChat()
  const input: Part[] = []

  if (params.audioBlob) {
    const audio = await toWavBase64(params.audioBlob)
    input.push({ inlineData: { mimeType: audio.mimeType, data: audio.data } })
  } else {
    input.push({ text: params.text ?? '' })
  }

  let response = await ask(chat, input)
  const result = emptyResult(params.text?.trim() ?? '')

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    const calls = readFunctionCalls(response)
    if (!calls.length) {
      applyText(result, safeText(response))
      return result
    }

    const responses: Part[] = []
    let producedUi = false

    for (const call of calls) {
      const args = (call.args ?? {}) as Record<string, unknown>
      const outcome = await executeTool(call.name, args, params.context)

      if (outcome.draft && !result.draft) result.draft = outcome.draft
      if (outcome.clarification && !result.clarification) result.clarification = outcome.clarification
      if (outcome.navigation && !result.navigation) result.navigation = outcome.navigation
      if (outcome.draft || outcome.clarification) producedUi = true

      responses.push({
        functionResponse: { name: call.name, response: outcome.result },
      })
    }

    // A draft or clarification ends the turn: the shopkeeper must decide.
    // Use any wording the model already sent, and skip one more full round trip
    // that would only restate it (and would resend the audio again).
    if (producedUi) {
      applyText(result, safeText(response))
      return result
    }

    // Feed results back so the model can phrase its final answer.
    response = await ask(chat, responses)
    applyText(result, safeText(response))
  }

  return result
}

export async function runAgent(params: RunAgentParams): Promise<AgentRunResult> {
  return isGroqConfigured ? runGroqAgent(params) : runGeminiAgent(params)
}
