import Anthropic from '@anthropic-ai/sdk'
import { AI_SYSTEM_PROMPT } from './prompt'

export const DEFAULT_MODEL = 'claude-haiku-5-5'
const EMERGENCY_REPLY =
  'This sounds like it needs urgent in-person veterinary care right now. Call the nearest emergency clinic ahead, keep your pet calm and warm, and do not give human medicine or induce vomiting unless a vet tells you to.'

let client = null
const getClient = () => (client ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY }))

/** Whether a live model is configured. Without a key the app answers from the knowledge base only. */
export const hasLiveModel = () => Boolean(process.env.ANTHROPIC_API_KEY)

/** Answer from retrieved knowledge only. Used when no API key is configured. */
export function fallbackAnswer({ docs, emergency }) {
  if (emergency) return EMERGENCY_REPLY
  if (!docs.length) {
    return "I don't have anything on that in the Cerca knowledge base yet. Try asking about training, feeding, health basics or lost pets."
  }
  const top = docs[0]
  return `${top.title}: ${top.text}\n\n(Offline mode: this answer comes straight from the Cerca knowledge base.)`
}

/** Ask the model. Returns the text of the reply. Throws on API failure. */
export async function generateAnswer({ prompt }) {
  const res = await getClient().messages.create({
    model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
    max_tokens: 600,
    system: AI_SYSTEM_PROMPT,
    messages: [{ role: 'user', content: prompt }],
  })
  return res.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim()
}
