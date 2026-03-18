import Anthropic from '@anthropic-ai/sdk'

let _anthropic: Anthropic | null = null

export function getAnthropic(): Anthropic {
  if (!_anthropic) {
    _anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
  }
  return _anthropic
}

export const anthropic = new Proxy({} as Anthropic, {
  get(_, prop) {
    return (getAnthropic() as unknown as Record<string | symbol, unknown>)[prop]
  },
})

export const CLAUDE_MODEL = 'claude-sonnet-4-6'

// ─── Extraction helper ────────────────────────────────────────────────────────

export async function extractWithClaude<T>(
  systemPrompt: string,
  userContent: string
): Promise<T> {
  const message = await getAnthropic().messages.create({
    model: CLAUDE_MODEL,
    max_tokens: 4096,
    system: systemPrompt,
    messages: [{ role: 'user', content: userContent }],
  })

  const text = message.content
    .filter((b) => b.type === 'text')
    .map((b) => (b as { type: 'text'; text: string }).text)
    .join('')

  // Extract JSON from the response (may be wrapped in ```json blocks)
  const jsonMatch =
    text.match(/```json\s*([\s\S]*?)\s*```/) || text.match(/(\{[\s\S]*\})/)

  if (!jsonMatch) {
    throw new Error(
      `Claude did not return valid JSON. Response: ${text.slice(0, 500)}`
    )
  }

  return JSON.parse(jsonMatch[1]) as T
}
