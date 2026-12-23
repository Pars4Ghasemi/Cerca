import { ApiError, json, clean, newId, readJson } from '../http'
import { KNOWLEDGE, retrieve, isEmergency } from '@/lib/knowledge'
import { buildPrompt } from '../ai/prompt'
import { generateAnswer, fallbackAnswer, hasLiveModel } from '../ai/provider'

const MAX_MESSAGE_LENGTH = 2000
const MAX_QUESTIONS_PER_HOUR = 30

export const routes = [
  {
    method: 'GET',
    path: 'knowledge',
    handler: async () => json({ knowledge: KNOWLEDGE.map(({ id, title, category, tags }) => ({ id, title, category, tags })) }),
  },
  {
    method: 'GET',
    path: 'ai/messages',
    async handler({ db, query }) {
      const sessionId = query.get('session_id')
      if (!sessionId) throw new ApiError(400, 'session_id is required')
      const docs = await db.collection('ai_messages').find({ sessionId }).sort({ createdAt: 1 }).limit(80).toArray()
      return json({ messages: clean(docs) })
    },
  },
  {
    method: 'POST',
    path: 'ai/chat',
    async handler({ db, request }) {
      const body = await readJson(request)
      const sessionId = String(body.session_id || '').trim()
      const message = String(body.message || '').trim()
      if (!sessionId || !message) throw new ApiError(400, 'session_id and message are required')
      if (message.length > MAX_MESSAGE_LENGTH) {
        throw new ApiError(400, 'That message is a bit too long — try asking in fewer words.')
      }

      const since = new Date(Date.now() - 3600_000).toISOString()
      if ((await db.collection('ai_messages').countDocuments({ role: 'user', createdAt: { $gte: since } })) >= MAX_QUESTIONS_PER_HOUR) {
        throw new ApiError(429, 'You have asked a lot of questions this hour. Please try again later.')
      }

      const emergency = isEmergency(message)
      const docs = retrieve(message, KNOWLEDGE, 3, emergency)
      const history = clean(await db.collection('ai_messages').find({ sessionId }).sort({ createdAt: -1 }).limit(6).toArray()).reverse()

      let answer
      if (hasLiveModel()) {
        try {
          answer = await generateAnswer({ prompt: buildPrompt({ history, docs, emergency, message }) })
        } catch (e) {
          console.error('Cerca AI error', e)
          throw new ApiError(502, 'Cerca AI could not answer right now. Please try again.')
        }
      } else {
        answer = fallbackAnswer({ docs, emergency })
      }

      const offTopic = answer.includes('[[OFFTOPIC]]')
      answer = answer.replace('[[OFFTOPIC]]', '').trim()
      const sources = offTopic ? [] : docs.map((d) => ({ id: d.id, title: d.title, category: d.category }))
      const now = Date.now()

      await db.collection('ai_messages').insertMany([
        { id: newId('m'), sessionId, role: 'user', content: message, createdAt: new Date(now).toISOString() },
        { id: newId('m'), sessionId, role: 'assistant', content: answer, sources, emergency, offTopic, createdAt: new Date(now + 1).toISOString() },
      ])
      return json({ answer, sources, emergency, offTopic, sessionId })
    },
  },
]
