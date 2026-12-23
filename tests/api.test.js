import { describe, it, expect, beforeAll } from 'vitest'
import { GET, POST } from '@/app/api/[[...path]]/route'

const call = async (fn, path, body) => {
  const req = new Request(`http://test/api/${path}`, {
    method: fn === GET ? 'GET' : 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  })
  const res = await fn(req, { params: Promise.resolve({ path: path.split('?')[0].split('/') }) })
  return { status: res.status, data: await res.json() }
}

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
