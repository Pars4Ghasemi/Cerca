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
