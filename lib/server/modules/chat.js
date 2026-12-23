import { ApiError, json, clean, clean1, newId, readJson, isNonEmpty } from '../http'
import { seed } from '../seed'
import { simulateReply } from '../chat/neighbours'

const MIN_LEN = 2
const MAX_LEN = 1000

/** Why a conversation may be marked urgent. Extend this list to add more urgent request types. */
export const URGENT_REASONS = { 'found-pet': 'Found a pet' }

const validText = (body) => {
  if (!isNonEmpty(body.text) || body.text.trim().length < MIN_LEN) throw new ApiError(400, 'Write a message first')
  if (body.text.trim().length > MAX_LEN) throw new ApiError(400, `Messages can be up to ${MAX_LEN} characters`)
  return body.text.trim()
}

const sortConversations = (list) =>
  [...list].sort((a, b) => {
    if ((a.priority === 'urgent') !== (b.priority === 'urgent')) return a.priority === 'urgent' ? -1 : 1
    return new Date(b.lastMessageAt) - new Date(a.lastMessageAt)
  })

/** Who the visitor is writing to: a report's author or a sitter. Returns lookup + new-conversation fields. */
async function resolveTarget(db, body) {
  if (body.reportId && body.sitterId) throw new ApiError(400, 'Choose either a report or a sitter')
  if (body.sitterId) {
    const sitter = await db.collection('sitters').findOne({ id: body.sitterId })
    if (!sitter) throw new ApiError(404, 'Sitter not found')
    return {
      lookup: { sitterId: sitter.id },
      fields: {
        participant: { id: sitter.id, name: sitter.name, initials: sitter.initials, role: 'sitter', neighborhood: sitter.neighborhood },
        reportId: null,
        sitterId: sitter.id,
        petName: null,
        subject: `Pet sitting with ${sitter.name}`,
      },
    }
  }
  const report = await db.collection('reports').findOne({ id: body.reportId })
  if (!report) throw new ApiError(404, 'Report not found')
  return {
    report,
    lookup: { reportId: report.id },
    fields: {
      participant: {
        id: `nb-${report.reporter.toLowerCase()}`,
        name: report.reporter,
        initials: report.reporter.slice(0, 2).toUpperCase(),
        role: report.status === 'lost' ? 'owner' : 'finder',
        neighborhood: report.neighborhood,
      },
      reportId: report.id,
      sitterId: null,
      petName: report.petName || null,
      subject: report.petName ? `About ${report.petName}` : `Found ${String(report.species || 'pet').toLowerCase()} in ${report.neighborhood}`,
    },
  }
}

const getConversation = async (db, id) => {
  const conversation = await db.collection('conversations').findOne({ id })
  if (!conversation) throw new ApiError(404, 'Conversation not found')
  return conversation
}

const messageDoc = (conversationId, from, author, text, priority, at) => ({
  id: newId('msg'),
  conversationId,
  from,
  author,
  text,
  priority,
  createdAt: at.toISOString(),
})

/**
 * Store the visitor's message and the neighbour's scripted reply, and update the conversation.
 * The reply is stamped one second later so ordering is stable.
 */
async function exchange(db, conversation, text, urgent) {
  const turn = await db.collection('messages').countDocuments({ conversationId: conversation.id, from: 'them' })
  const replyText = simulateReply({ conversation, text, urgent, turn })
  const now = Date.now()
  const mine = messageDoc(conversation.id, 'me', seed.demoUser.name, text, urgent ? 'urgent' : 'normal', new Date(now))
  const reply = messageDoc(conversation.id, 'them', conversation.participant.name, replyText, 'normal', new Date(now + 1000))
  await db.collection('messages').insertMany([{ ...mine }, { ...reply }])
  await db.collection('conversations').updateOne(
    { id: conversation.id },
    { $set: { lastMessage: replyText, lastMessageAt: reply.createdAt, unread: 1 } }
  )
  return { mine, reply }
}

export const routes = [
  {
    method: 'GET',
    path: 'conversations',
    async handler({ db }) {
      const conversations = sortConversations(clean(await db.collection('conversations').find({}).toArray()))
      return json({
        conversations,
        unread: conversations.reduce((n, c) => n + (c.unread || 0), 0),
        urgentUnread: conversations.filter((c) => c.priority === 'urgent' && c.unread).length,
      })
    },
  },
  {
    method: 'GET',
    path: 'conversations/:id',
    async handler({ db, params }) {
      const conversation = await getConversation(db, params.id)
      const messages = clean(await db.collection('messages').find({ conversationId: params.id }).sort({ createdAt: 1 }).toArray())
      return json({ conversation: clean1(conversation), messages })
    },
  },
  {
    // Start (or continue) a conversation with the person behind a report, or with a sitter.
    method: 'POST',
    path: 'conversations',
    async handler({ db, request }) {
      const body = await readJson(request)
      const text = validText(body)
      const target = await resolveTarget(db, body)

      const urgent = body.urgent === true
      if (urgent && target.report?.status !== 'lost') {
        throw new ApiError(400, 'Only a lost-pet report can be answered with an urgent "found" message')
      }

      let conversation = await db.collection('conversations').findOne(target.lookup)
      const isNew = !conversation
      if (isNew) {
        conversation = { id: newId('conv'), ...target.fields, priority: 'normal', reason: null, unread: 0, lastMessage: '', lastMessageAt: new Date().toISOString(), createdAt: new Date().toISOString() }
        await db.collection('conversations').insertOne({ ...conversation })
      }
      if (urgent && conversation.priority !== 'urgent') {
        conversation = { ...conversation, priority: 'urgent', reason: 'found-pet' }
        await db.collection('conversations').updateOne({ id: conversation.id }, { $set: { priority: 'urgent', reason: 'found-pet' } })
      }

      const { mine, reply } = await exchange(db, conversation, text, urgent)
      const saved = await db.collection('conversations').findOne({ id: conversation.id })
      return json({ conversation: clean1(saved), messages: [mine, reply] }, isNew ? 201 : 200)
    },
  },
  {
    method: 'POST',
    path: 'conversations/:id/messages',
    async handler({ db, params, request }) {
      const body = await readJson(request)
      const text = validText(body)
      const conversation = await getConversation(db, params.id)
      const { mine, reply } = await exchange(db, conversation, text, false)
      return json({ message: mine, reply }, 201)
    },
  },
  {
    method: 'POST',
    path: 'conversations/:id/read',
    async handler({ db, params }) {
      await getConversation(db, params.id)
      await db.collection('conversations').updateOne({ id: params.id }, { $set: { unread: 0 } })
      return json({ ok: true })
    },
  },
]
