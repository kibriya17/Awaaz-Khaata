/**
 * The system prompt asks Gemini to answer with exactly two labeled lines so we
 * can show the shopkeeper what it understood. This keeps that parsing in one
 * testable, dependency-free place.
 */
export function parseAgentReply(raw: string): { transcript: string; reply: string } {
  if (!raw) return { transcript: '', reply: '' }

  const transcript = raw.match(/TRANSCRIPT\s*:\s*(.+)/i)?.[1]?.trim() ?? ''
  const reply = raw.match(/REPLY\s*:\s*([\s\S]+)/i)?.[1]?.trim() ?? ''

  if (transcript || reply) {
    return { transcript, reply: reply || raw.trim() }
  }

  return { transcript: '', reply: raw.trim() }
}
