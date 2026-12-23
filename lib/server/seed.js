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
}
const RESET_ONLY = ['contacts', 'bookings', 'interests', 'cart', 'ai_messages']

export { SEED_VERSION }
export const PROGRESS_ID = 'progress-mia'

let inflight = null

async function runSeed(db, force) {
  const meta = await db.collection('meta').findOne({ id: 'seed' })
  if (!force && meta && meta.version === SEED_VERSION) return false

  for (const [name, docs] of Object.entries(COLLECTIONS)) {
    await db.collection(name).deleteMany({})
    if (docs.length) await db.collection(name).insertMany(docs.map((d) => ({ ...d })))
  }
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
 * Seed demo data when missing or outdated (or when forced).
 * Concurrent callers share one in-flight run so first-load requests cannot race.
 */
export function ensureSeed(db, force = false) {
  const run = async () => {
    if (inflight) await inflight.catch(() => {})
    return runSeed(db, force)
  }
  const p = run().finally(() => {
    if (inflight === p) inflight = null
  })
  inflight = p
  return p
}

export { seed }
