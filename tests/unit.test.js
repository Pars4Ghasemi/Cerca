import { describe, it, expect } from 'vitest'
import { compile, createRouter } from '@/lib/server/router'
import { escapeRegExp, newId, clean } from '@/lib/server/http'
import { retrieve, isEmergency, KNOWLEDGE } from '@/lib/knowledge'
import { buildPrompt } from '@/lib/server/ai/prompt'
import { fallbackAnswer } from '@/lib/server/ai/provider'

describe('router', () => {
  it('captures params and rejects other shapes', () => {
    const m = compile('posts/:id/like')
    expect(m(['posts', 'p1', 'like'])).toEqual({ id: 'p1' })
    expect(m(['posts', 'p1'])).toBeNull()
    expect(m(['posts', 'p1', 'save'])).toBeNull()
  })

  it('matches on method and path', () => {
    const h = () => {}
    const resolve = createRouter([{ method: 'POST', path: 'cart', handler: h }])
    expect(resolve('POST', ['cart'])?.route.handler).toBe(h)
    expect(resolve('GET', ['cart'])).toBeNull()
  })
})

describe('http helpers', () => {
  it('escapes regex metacharacters', () => {
    expect(new RegExp(`^${escapeRegExp('a.b(c')}$`).test('a.b(c')).toBe(true)
    expect(new RegExp(`^${escapeRegExp('.*')}$`).test('anything')).toBe(false)
  })
  it('builds prefixed ids and strips _id', () => {
    expect(newId('x')).toMatch(/^x-[0-9a-f]{8}$/)
    expect(clean([{ _id: 1, a: 2 }])).toEqual([{ a: 2 }])
  })
})

describe('Cerca AI grounding', () => {
  it('flags emergencies', () => {
    expect(isEmergency('my dog ate chocolate and is having a seizure')).toBe(true)
    expect(isEmergency('how do I teach sit?')).toBe(false)
  })
  it('retrieves relevant knowledge', () => {
    const docs = retrieve('my dog pulls on the leash', KNOWLEDGE, 3, false)
    expect(docs[0].id).toBe('kb-leash')
  })
  it('falls back offline without inventing content', () => {
    expect(fallbackAnswer({ docs: [], emergency: false })).toMatch(/knowledge base/)
    expect(fallbackAnswer({ docs: [], emergency: true })).toMatch(/urgent/)
    const docs = retrieve('leash pulling', KNOWLEDGE, 1, false)
    expect(fallbackAnswer({ docs, emergency: false })).toContain(docs[0].title)
  })
  it('marks emergency mode and empty knowledge in the prompt', () => {
    const p = buildPrompt({ history: [], docs: [], emergency: true, message: 'help' })
    expect(p).toContain('EMERGENCY MODE: ON')
    expect(p).toContain('nothing relevant found')
  })
})

import { simulateReply } from '@/lib/server/chat/neighbours'

describe('simulated neighbours', () => {
  const conv = { petName: 'Rocco', participant: { role: 'owner', neighborhood: 'Kreuzberg' } }
  it('answers the first urgent message with urgency', () => {
    expect(simulateReply({ conversation: conv, text: 'I found him', urgent: true, turn: 0 })).toMatch(/right away/)
  })
  it('responds to keywords and cycles through fallbacks', () => {
    expect(simulateReply({ conversation: conv, text: 'where can we meet', urgent: false, turn: 1 })).toMatch(/Kreuzberg/)
    const a = simulateReply({ conversation: conv, text: 'hmm', urgent: false, turn: 0 })
    const b = simulateReply({ conversation: conv, text: 'hmm', urgent: false, turn: 1 })
    expect(a).not.toBe(b)
  })
  it('has a script for every role', () => {
    for (const role of ['owner', 'finder', 'sitter']) {
      expect(simulateReply({ conversation: { participant: { role, neighborhood: 'Mitte' } }, text: 'hello', urgent: false, turn: 0 }).length).toBeGreaterThan(10)
    }
  })
})
