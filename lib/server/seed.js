import seed, { SEED_VERSION } from '@/lib/seed-data'

const COLLECTIONS = {
  reports: seed.reports,
  posts: seed.posts,
  questions: seed.questions,
  lessons: seed.lessons,
  products: seed.products,
  sitters: seed.sitters,
  rehoming: seed.rehoming,
  badges: seed.badges,
  conversations: seed.conversations,
  messages: seed.messages,
}
const RESET_ONLY = ['bookings', 'interests', 'cart', 'ai_messages']

export { SEED_VERSION }
export const PROGRESS_ID = 'progress-mia'

const inflight = new Map() // one in-flight seed per sandbox

async function runSeed(db, force) {
  const meta = await db.collection('meta').findOne({ id: 'seed' })
  if (!force && meta && meta.version === SEED_VERSION) return false

  for (const [name, docs] of Object.entries(COLLECTIONS)) {
    await db.collection(name).deleteMany({})
    if (docs.length) await db.collection(name).insertMany(docs.map((d) => ({ ...d })))
  }
  await db.collection('meta').deleteMany({})
  for (const name of RESET_ONLY) await db.collection(name).deleteMany({})
  await db.collection('profile').deleteMany({})
  await db.collection('profile').insertOne({ id: 'profile', user: seed.demoUser, pet: seed.demoPet })
  await db.collection('progress').deleteMany({})
  await db.collection('progress').insertOne({ ...seed.progress })
  await db
    .collection('meta')
    .updateOne({ id: 'seed' }, { $set: { id: 'seed', version: SEED_VERSION, seededAt: new Date().toISOString() } }, { upsert: true })
  return true
}

/**
 * Seed the sandbox's demo data when missing or outdated (or when forced).
 * Concurrent callers for one sandbox share one in-flight run so first-load requests cannot race.
 */
export function ensureSeed(db, force = false) {
  const key = db.sid
  const prior = inflight.get(key)
  const p = (async () => {
    if (prior) await prior.catch(() => {})
    return runSeed(db, force)
  })().finally(() => {
    if (inflight.get(key) === p) inflight.delete(key)
  })
  inflight.set(key, p)
  return p
}

export { seed }
