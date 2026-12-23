import { createHash } from 'node:crypto'
import { ApiError } from './http'

/**
 * Per-visitor sandboxes.
 *
 * The demo is public and has no auth, so a shared database would let anyone change or wipe what
 * other visitors see. Instead every visitor gets a private copy of the demo data, keyed by an
 * unguessable cookie. All reads and writes are scoped to it, and it expires on its own (TTL index).
 */

const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d)
export const LIMITS = {
  ttlMs: num(process.env.SANDBOX_TTL_HOURS, 6) * 3600_000,
  maxSandboxes: num(process.env.MAX_SANDBOXES, 300),
  maxPerIp: num(process.env.MAX_SANDBOXES_PER_IP, 10),
  maxWrites: num(process.env.MAX_WRITES_PER_SANDBOX, 500),
}

export const SID_COOKIE = 'cerca_sid'
const SID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

export const newSid = () => crypto.randomUUID()

export function readSid(request) {
  const header = request.headers.get('cookie') || ''
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=')
    if (k === SID_COOKIE && SID_RE.test(v.join('='))) return v.join('=')
  }
  return null
}

export function sidCookie(sid, secure) {
  return `${SID_COOKIE}=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(LIMITS.ttlMs / 1000)}${secure ? '; Secure' : ''}`
}

export function clientKey(request) {
  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'
  return createHash('sha256').update(ip).digest('hex').slice(0, 24)
}

const DATA_COLLECTIONS = [
  'reports', 'posts', 'questions', 'lessons', 'products', 'sitters', 'rehoming', 'badges',
  'conversations', 'messages', 'bookings', 'interests', 'cart', 'ai_messages', 'profile', 'progress', 'meta',
]

let indexes = null
/** Create TTL and lookup indexes once per server instance. */
export function ensureIndexes(db) {
  indexes ??= (async () => {
    for (const name of [...DATA_COLLECTIONS, 'sandboxes']) {
      await db.collection(name).createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 })
    }
    for (const name of DATA_COLLECTIONS) await db.collection(name).createIndex({ sid: 1, id: 1 })
    await db.collection('sandboxes').createIndex({ sid: 1 }, { unique: true })
    await db.collection('sandboxes').createIndex({ ipKey: 1 })
  })().catch((e) => {
    indexes = null
    throw e
  })
  return indexes
}

/** Register the visitor's sandbox (capped globally and per client) or refuse with 503. */
export async function ensureSandbox(db, sid, ipKey) {
  const sandboxes = db.collection('sandboxes')
  if (await sandboxes.findOne({ sid })) return
  const [total, mine] = await Promise.all([
    sandboxes.countDocuments({}),
    sandboxes.countDocuments({ ipKey }),
  ])
  if (total >= LIMITS.maxSandboxes || mine >= LIMITS.maxPerIp) {
    throw new ApiError(503, 'The demo is busy right now. Please try again in a little while.')
  }
  const now = Date.now()
  await sandboxes
    .insertOne({ sid, ipKey, writes: 0, createdAt: new Date(now), expireAt: new Date(now + LIMITS.ttlMs) })
    .catch((e) => {
      if (e?.code !== 11000) throw e // concurrent first requests: already created
    })
}

/** Count one write against the sandbox budget; refuse with 429 when it is spent. */
export async function chargeWrite(db, sid) {
  const doc = await db
    .collection('sandboxes')
    .findOneAndUpdate({ sid }, { $inc: { writes: 1 } }, { returnDocument: 'after' })
  if (doc && doc.writes > LIMITS.maxWrites) {
    throw new ApiError(429, 'You have reached the demo limit for changes. Reset the demo data or come back later.')
  }
}

/** A database facade whose collections only see, and only create, documents of one sandbox. */
export function scopedDb(db, sid) {
  const expireAt = () => new Date(Date.now() + LIMITS.ttlMs)
  return {
    sid,
    collection(name) {
      const col = db.collection(name)
      const scope = (filter = {}) => ({ ...filter, sid })
      const stamp = (doc) => ({ ...doc, sid, expireAt: expireAt() })
      return {
        find: (filter, opts) => col.find(scope(filter), opts),
        findOne: (filter, opts) => col.findOne(scope(filter), opts),
        countDocuments: (filter) => col.countDocuments(scope(filter)),
        insertOne: (doc) => col.insertOne(stamp(doc)),
        insertMany: (docs) => col.insertMany(docs.map(stamp)),
        deleteMany: (filter) => col.deleteMany(scope(filter)),
        updateOne: (filter, update, opts) =>
          col.updateOne(scope(filter), opts?.upsert ? { ...update, $setOnInsert: { expireAt: expireAt() } } : update, opts),
      }
    },
  }
}
