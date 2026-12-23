import { describe, it, expect, beforeAll } from 'vitest'
import { GET, POST } from '@/app/api/[[...path]]/route'

/** Each client keeps its own cookie jar, like a separate browser. */
const makeClient = (ip = '1.1.1.1') => {
  let cookie = ''
  const call = async (fn, path, body, extraHeaders = {}) => {
    const req = new Request(`http://test/api/${path}`, {
      method: fn === GET ? 'GET' : 'POST',
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip, ...(cookie ? { cookie } : {}), ...extraHeaders },
    })
    const res = await fn(req, { params: Promise.resolve({ path: path.split('?')[0].split('/') }) })
    const set = res.headers.get('set-cookie')
    if (set) cookie = set.split(';')[0]
    return { status: res.status, data: await res.json(), headers: res.headers }
  }
  return { call }
}

const call = makeClient().call

beforeAll(async () => {
  const r = await call(POST, 'seed', {})
  expect(r.status).toBe(200)
})

describe('catalog', () => {
  it('health', async () => expect((await call(GET, 'health')).data.ok).toBe(true))
  it('bootstrap returns the home payload', async () => {
    const { data } = await call(GET, 'bootstrap')
    expect(data.user.name).toBeTruthy()
    expect(data.nearbyReports.length).toBeGreaterThan(0)
    expect(data.badges).toHaveLength(5)
  })
  it('lists and details', async () => {
    const { data } = await call(GET, 'sitters')
    expect(data.sitters.length).toBeGreaterThan(0)
    expect((await call(GET, `sitters/${data.sitters[0].id}`)).data.sitter.id).toBe(data.sitters[0].id)
    expect((await call(GET, 'sitters/nope')).status).toBe(404)
  })
  it('unknown route is 404', async () => expect((await call(GET, 'nope')).status).toBe(404))
})

describe('reports', () => {
  it('validates input', async () => {
    expect((await call(POST, 'reports', { status: 'x', lat: 1, lng: 1 })).status).toBe(400)
    expect((await call(POST, 'reports', { status: 'lost' })).status).toBe(400)
  })
  it('creates and filters, treating species as literal text', async () => {
    const created = await call(POST, 'reports', { status: 'lost', lat: 52.5, lng: 13.4, species: 'Dog' })
    expect(created.status).toBe(201)
    const dogs = await call(GET, 'reports?status=lost&species=Dog')
    expect(dogs.data.reports.every((r) => r.status === 'lost')).toBe(true)
    expect((await call(GET, 'reports?species=.*')).data.reports).toHaveLength(0)
  })
})

describe('community', () => {
  it('post, like toggle, comment', async () => {
    expect((await call(POST, 'posts', { text: '  ' })).status).toBe(400)
    const { data } = await call(POST, 'posts', { text: 'Hello Kiez' })
    const id = data.post.id
    expect((await call(POST, `posts/${id}/like`)).data.post.likes).toBe(1)
    expect((await call(POST, `posts/${id}/like`)).data.post.likes).toBe(0)
    const c = await call(POST, `posts/${id}/comments`, { text: 'Nice!' })
    expect(c.data.post.comments).toBe(1)
  })
  it('question, answer, votes', async () => {
    expect((await call(POST, 'questions', { title: 'short' })).status).toBe(400)
    const q = (await call(POST, 'questions', { title: 'How often should I walk a puppy?' })).data.question
    const a = await call(POST, `questions/${q.id}/answers`, { body: 'Short walks, often.' })
    const answerId = a.data.question.answers[0].id
    const v = await call(POST, `questions/${q.id}/answers/${answerId}/vote`)
    expect(v.data.question.answers[0].votes).toBe(1)
    expect((await call(POST, 'questions/missing/vote')).status).toBe(404)
  })
})

describe('learning', () => {
  it('awards points once and tracks streak', async () => {
    const lessons = (await call(GET, 'lessons')).data.lessons
    const first = await call(POST, 'progress/complete', { lessonId: lessons[0].id })
    expect(first.data.already).toBe(false)
    expect(first.data.awarded).toBeGreaterThan(0)
    const again = await call(POST, 'progress/complete', { lessonId: lessons[0].id })
    expect(again.data.already).toBe(true)
    expect(again.data.awarded).toBe(0)
    expect((await call(POST, 'progress/complete', { lessonId: 'nope' })).status).toBe(404)
  })
})

describe('services', () => {
  it('books a sitter and expresses rehoming interest', async () => {
    const sitter = (await call(GET, 'sitters')).data.sitters[0]
    expect((await call(POST, 'bookings', { sitterId: sitter.id })).status).toBe(400)
    expect((await call(POST, 'bookings', { sitterId: sitter.id, date: '2027-01-02' })).status).toBe(201)
    const pet = (await call(GET, 'rehoming')).data.rehoming[0]
    expect((await call(POST, 'interests', { petId: pet.id, message: 'short' })).status).toBe(400)
    expect((await call(POST, 'interests', { petId: pet.id, message: 'I have a garden and time.' })).status).toBe(201)
  })
})

describe('marketplace cart', () => {
  it('add, update, remove, clear with correct totals', async () => {
    await call(POST, 'cart/clear', {})
    const p = (await call(GET, 'products')).data.products[0]
    const added = await call(POST, 'cart/add', { productId: p.id, qty: 2 })
    expect(added.status).toBe(201)
    expect(added.data.cart.count).toBe(2)
    expect(added.data.cart.subtotal).toBeCloseTo(p.price * 2, 2)
    expect((await call(POST, 'cart/update', { productId: p.id, qty: 5 })).data.cart.count).toBe(5)
    expect((await call(POST, 'cart/update', { productId: p.id })).status).toBe(400)
    expect((await call(POST, 'cart/remove', { productId: p.id })).data.cart.count).toBe(0)
    expect((await call(POST, 'cart/add', { productId: 'nope' })).status).toBe(404)
  })
})

describe('Cerca AI (offline fallback)', () => {
  it('answers from the knowledge base and persists the conversation', async () => {
    expect((await call(POST, 'ai/chat', { message: 'hi' })).status).toBe(400)
    const r = await call(POST, 'ai/chat', { session_id: 's1', message: 'my dog pulls on the leash' })
    expect(r.status).toBe(200)
    expect(r.data.sources.length).toBeGreaterThan(0)
    const hist = await call(GET, 'ai/messages?session_id=s1')
    expect(hist.data.messages.map((m) => m.role)).toEqual(['user', 'assistant'])
  })
  it('flags emergencies', async () => {
    const r = await call(POST, 'ai/chat', { session_id: 's2', message: 'my dog ate chocolate and is having a seizure' })
    expect(r.data.emergency).toBe(true)
  })
})

describe('visitor sandboxes', () => {
  it('issues an HttpOnly cookie and does not leak internal fields', async () => {
    const c = makeClient('2.2.2.2')
    const res = await c.call(GET, 'bootstrap')
    expect(res.headers.get('set-cookie')).toMatch(/cerca_sid=[0-9a-f-]{36}; Path=\/; HttpOnly; SameSite=Lax/)
    expect(JSON.stringify(res.data)).not.toMatch(/"sid"|"expireAt"|"_id"/)
  })

  it('isolates writes between visitors', async () => {
    const a = makeClient('3.3.3.3')
    const b = makeClient('4.4.4.4')
    const post = (await a.call(POST, 'posts', { text: 'only mine' })).data.post
    expect((await a.call(GET, 'posts')).data.posts.some((p) => p.id === post.id)).toBe(true)
    expect((await b.call(GET, 'posts')).data.posts.some((p) => p.id === post.id)).toBe(false)
    expect((await b.call(POST, `posts/${post.id}/like`)).status).toBe(404)
  })

  it('reset only affects the caller', async () => {
    const a = makeClient('5.5.5.5')
    const b = makeClient('6.6.6.6')
    const pa = (await a.call(POST, 'posts', { text: 'a keeps this' })).data.post
    const pb = (await b.call(POST, 'posts', { text: 'b keeps this' })).data.post
    await a.call(POST, 'seed', {})
    expect((await a.call(GET, 'posts')).data.posts.some((p) => p.id === pa.id)).toBe(false)
    expect((await b.call(GET, 'posts')).data.posts.some((p) => p.id === pb.id)).toBe(true)
  })

  it('ignores forged or malformed cookies', async () => {
    const boot = await makeClient('7.7.7.8').call(GET, 'bootstrap', undefined, { cookie: 'cerca_sid=not-a-uuid' })
    expect(boot.status).toBe(200)
    expect(boot.headers.get('set-cookie')).toMatch(/cerca_sid=[0-9a-f-]{36}/)
  })

  it('health does not create a sandbox or cookie', async () => {
    const res = await makeClient('8.8.8.8').call(GET, 'health')
    expect(res.status).toBe(200)
    expect(res.headers.get('set-cookie')).toBeNull()
  })

  it('caps sandboxes per client', async () => {
    const { LIMITS } = await import('@/lib/server/sandbox')
    const before = LIMITS.maxPerIp
    LIMITS.maxPerIp = 1
    try {
      const ip = `9.${Date.now() % 250}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`
      expect((await makeClient(ip).call(GET, 'bootstrap')).status).toBe(200)
      const second = await makeClient(ip).call(GET, 'bootstrap')
      expect(second.status).toBe(503)
      expect(second.headers.get('set-cookie')).toBeNull()
    } finally {
      LIMITS.maxPerIp = before
    }
  })

  it('limits changes per sandbox', async () => {
    const { LIMITS } = await import('@/lib/server/sandbox')
    const before = LIMITS.maxWrites
    LIMITS.maxWrites = 2
    try {
      const c = makeClient('10.1.1.1')
      expect((await c.call(POST, 'posts', { text: 'one' })).status).toBe(201)
      expect((await c.call(POST, 'posts', { text: 'two' })).status).toBe(201)
      expect((await c.call(POST, 'posts', { text: 'three' })).status).toBe(429)
      expect((await c.call(GET, 'posts')).status).toBe(200) // reads stay free
    } finally {
      LIMITS.maxWrites = before
    }
  })

  it('rejects oversized bodies and unsafe photos', async () => {
    const c = makeClient('11.1.1.1')
    expect((await c.call(POST, 'posts', { text: 'x'.repeat(700_000) })).status).toBe(413)
    expect((await c.call(POST, 'posts', { text: 'hi', photo: 'javascript:alert(1)' })).status).toBe(400)
    expect((await c.call(POST, 'posts', { text: 'hi', photo: 'data:text/html;base64,AAAA' })).status).toBe(400)
    expect((await c.call(POST, 'posts', { text: 'hi', photo: 'data:image/png;base64,AAAA' })).status).toBe(201)
  })

  it('rate-limits Cerca AI questions per sandbox', async () => {
    const c = makeClient('12.1.1.1')
    for (let i = 0; i < 30; i++) {
      expect((await c.call(POST, 'ai/chat', { session_id: 's', message: 'leash pulling' })).status).toBe(200)
    }
    expect((await c.call(POST, 'ai/chat', { session_id: 's', message: 'leash pulling' })).status).toBe(429)
  })
})

describe('chat', () => {
  it('lists seeded conversations with urgent first and unread counts', async () => {
    const c = makeClient('20.1.1.1')
    const { data } = await c.call(GET, 'conversations')
    expect(data.conversations.length).toBeGreaterThan(0)
    expect(data.conversations[0].priority).toBe('urgent')
    expect(data.unread).toBeGreaterThan(0)
    expect(data.urgentUnread).toBe(1)
  })

  it('returns a thread in order and marks it read', async () => {
    const c = makeClient('20.1.1.2')
    const { data } = await c.call(GET, 'conversations/conv-rocco')
    expect(data.messages.map((m) => m.from)).toEqual(['me', 'them'])
    await c.call(POST, 'conversations/conv-rocco/read')
    const list = (await c.call(GET, 'conversations')).data
    expect(list.urgentUnread).toBe(0)
    expect((await c.call(GET, 'conversations/nope')).status).toBe(404)
  })

  it('starts an urgent "found a pet" conversation and gets an urgent-aware reply', async () => {
    const c = makeClient('20.1.1.3')
    const res = await c.call(POST, 'conversations', { reportId: 'rep-balu', text: 'I have Balu with me right now', urgent: true })
    expect(res.status).toBe(201)
    expect(res.data.conversation.priority).toBe('urgent')
    expect(res.data.conversation.reason).toBe('found-pet')
    expect(res.data.messages.map((m) => m.from)).toEqual(['me', 'them'])
    expect(res.data.messages[0].priority).toBe('urgent')
    // The same report keeps one conversation.
    const again = await c.call(POST, 'conversations', { reportId: 'rep-balu', text: 'Where can we meet?' })
    expect(again.status).toBe(200)
    expect(again.data.conversation.id).toBe(res.data.conversation.id)
    const list = (await c.call(GET, 'conversations')).data.conversations
    expect(list.filter((x) => x.reportId === 'rep-balu')).toHaveLength(1)
  })

  it('sends follow-up messages and stays scoped to the visitor', async () => {
    const a = makeClient('20.1.1.4')
    const b = makeClient('20.1.1.5')
    const sent = await a.call(POST, 'conversations/conv-nala/messages', { text: 'Where can we meet?' })
    expect(sent.status).toBe(201)
    expect(sent.data.reply.from).toBe('them')
    expect((await a.call(GET, 'conversations/conv-nala')).data.messages.length).toBe(4)
    expect((await b.call(GET, 'conversations/conv-nala')).data.messages.length).toBe(2)
  })

  it('validates input', async () => {
    const c = makeClient('20.1.1.6')
    expect((await c.call(POST, 'conversations', { reportId: 'rep-balu', text: ' ' })).status).toBe(400)
    expect((await c.call(POST, 'conversations', { reportId: 'nope', text: 'hello there' })).status).toBe(404)
    expect((await c.call(POST, 'conversations', { reportId: 'rep-found-mitte', text: 'hello there', urgent: true })).status).toBe(400)
    expect((await c.call(POST, 'conversations/conv-nala/messages', { text: 'x'.repeat(1001) })).status).toBe(400)
    expect((await c.call(POST, 'conversations/nope/messages', { text: 'hello' })).status).toBe(404)
  })

  it('starts and reuses a conversation with a sitter, never urgent', async () => {
    const c = makeClient('20.1.1.8')
    const first = await c.call(POST, 'conversations', { sitterId: 'st-jonas', text: 'Are you free on Friday?' })
    expect(first.status).toBe(201)
    expect(first.data.conversation.participant.role).toBe('sitter')
    expect(first.data.conversation.priority).toBe('normal')
    const again = await c.call(POST, 'conversations', { sitterId: 'st-jonas', text: 'And on Saturday?' })
    expect(again.data.conversation.id).toBe(first.data.conversation.id)
    // The seeded thread with Anna is reused rather than duplicated.
    const anna = await c.call(POST, 'conversations', { sitterId: 'st-anna', text: 'Tuesday works for me' })
    expect(anna.data.conversation.id).toBe('conv-anna')
    expect((await c.call(POST, 'conversations', { sitterId: 'st-jonas', text: 'hello there', urgent: true })).status).toBe(400)
    expect((await c.call(POST, 'conversations', { sitterId: 'nope', text: 'hello there' })).status).toBe(404)
    expect((await c.call(POST, 'conversations', { sitterId: 'st-jonas', reportId: 'rep-balu', text: 'hello there' })).status).toBe(400)
  })

  it('unlocks the Caring Owner badge after contacting a report', async () => {
    const c = makeClient('20.1.1.7')
    const before = (await c.call(GET, 'badges')).data.badges.find((b) => b.id === 'bd-caring')
    expect(before.unlocked).toBe(false)
    await c.call(POST, 'conversations', { reportId: 'rep-balu', text: 'I think I saw him' })
    const after = (await c.call(GET, 'badges')).data.badges.find((b) => b.id === 'bd-caring')
    expect(after.unlocked).toBe(true)
  })
})
