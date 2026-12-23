import { ApiError, json, clean, clean1 } from '../http'
import { seed, SEED_VERSION, ensureSeed, PROGRESS_ID } from '../seed'
import { badgesFor } from './learning'

const LISTS = ['posts', 'questions', 'lessons', 'products', 'sitters', 'rehoming']
const DETAIL_KEYS = { sitters: 'sitter', rehoming: 'pet', products: 'product' }

const listRoute = (name) => ({
  method: 'GET',
  path: name,
  handler: async ({ db }) => json({ [name]: clean(await db.collection(name).find({}).toArray()) }),
})

const detailRoute = (name) => ({
  method: 'GET',
  path: `${name}/:id`,
  async handler({ db, params }) {
    const doc = await db.collection(name).findOne({ id: params.id })
    if (!doc) throw new ApiError(404, 'Not found')
    return json({ [DETAIL_KEYS[name]]: clean1(doc) })
  },
})

export const routes = [
  {
    method: 'GET',
    path: 'health',
    public: true, // no sandbox: uptime pings must not create visitor data
    async handler({ db }) {
      await db.command({ ping: 1 })
      return json({ ok: true, seedVersion: SEED_VERSION })
    },
  },
  {
    method: 'POST',
    path: 'seed', // resets only the caller's own sandbox
    skipSeed: true,
    async handler({ db }) {
      await ensureSeed(db, true)
      return json({ ok: true, reseeded: true, version: SEED_VERSION })
    },
  },
  {
    method: 'GET',
    path: 'bootstrap',
    async handler({ db }) {
      const [profile, progress, reports, posts, lessons] = await Promise.all([
        db.collection('profile').findOne({ id: 'profile' }),
        db.collection('progress').findOne({ id: PROGRESS_ID }),
        db.collection('reports').find({}).toArray(),
        db.collection('posts').find({}).toArray(),
        db.collection('lessons').find({}).toArray(),
      ])
      const allReports = clean(reports).sort((a, b) => (a.distanceKm ?? 99) - (b.distanceKm ?? 99))
      const allLessons = clean(lessons)
      const highlights = clean(posts)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 2)
      return json({
        user: profile?.user || seed.demoUser,
        pet: profile?.pet || seed.demoPet,
        progress: clean1(progress) || seed.progress,
        nearbyReports: allReports.slice(0, 4),
        counts: {
          lost: allReports.filter((r) => r.status === 'lost').length,
          found: allReports.filter((r) => r.status === 'found').length,
        },
        todayLesson: allLessons.find((l) => l.today) || allLessons[0],
        highlights,
        badges: await badgesFor(db),
      })
    },
  },
  ...LISTS.map(listRoute),
  ...Object.keys(DETAIL_KEYS).map(detailRoute),
]
