import type { TKey } from '../i18n'

/** Raw SDK message, used to show developers exactly what Firebase said. */
export function agentErrorDetail(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return message.slice(0, 400)
}

/**
 * Turns AI SDK errors into one of the friendly voice-sheet messages.
 * Order matters: "API not enabled" must win over the generic permission branch.
 */
export function agentErrorKey(error: unknown): TKey {
  const lower = agentErrorDetail(error).toLowerCase()

  if (
    lower.includes('has not been used') ||
    lower.includes('is disabled') ||
    lower.includes('not been enabled') ||
    lower.includes('enable it by visiting') ||
    lower.includes('service_disabled')
  ) {
    return 'aiNotEnabled'
  }

  if (
    lower.includes('timed out') ||
    lower.includes('timeout has expired') ||
    lower.includes('deadline exceeded')
  ) {
    return 'aiTimeout'
  }

  if (
    lower.includes('app check') ||
    lower.includes('appcheck') ||
    lower.includes('attestation') ||
    lower.includes('debug token')
  ) {
    return 'aiAppCheck'
  }

  if (
    lower.includes('quota') ||
    lower.includes('resource_exhausted') ||
    lower.includes('429') ||
    lower.includes('rate limit')
  ) {
    return 'aiQuota'
  }

  // A bad Groq key is a different fix from Firebase App Check/AI Logic: say so.
  if (lower.includes('groq 401') || (lower.includes('groq') && lower.includes('invalid api key'))) {
    return 'aiGroqKey'
  }

  if (
    lower.includes('permission') ||
    lower.includes('unauthenticated') ||
    lower.includes('api key') ||
    lower.includes('403') ||
    lower.includes('not enabled')
  ) {
    return 'aiBlocked'
  }

  return 'aiError'
}
