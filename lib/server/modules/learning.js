import { ApiError, json, clean1, readJson } from '../http'
import { seed, PROGRESS_ID } from '../seed'

/** Badge definitions evaluated against the user's current progress. */
export async function badgesFor(db) {
  const progress = await db.collection('progress').findOne({ id: PROGRESS_ID })
  const contacts = (await db.collection('conversations').find({}).toArray()).filter((c) => c.reportId && !c.seeded).length
  const done = progress?.completedLessons?.length || 0
  const streak = progress?.streak || 0
  const defs = [
    { id: 'bd-starter', emoji: '\u{1F43E}', name: 'Starter', description: 'Complete your first lesson', progress: Math.min(done, 1), target: 1 },
    { id: 'bd-smart', emoji: '\u{1F9E0}', name: 'Smart Paw', description: 'Complete 5 lessons', progress: done, target: 5 },
    { id: 'bd-streak7', emoji: '\u{1F525}', name: '7 Day Streak', description: 'Learn 7 days in a row', progress: streak, target: 7 },
    { id: 'bd-explorer', emoji: '\u{1F30D}', name: 'Explorer', description: 'Stay active for a full week', progress: streak, target: 7 },
    { id: 'bd-caring', emoji: '\u2764\uFE0F', name: 'Caring Owner', description: 'Help with a lost pet report', progress: Math.min(contacts, 1), target: 1 },
  ]
  return defs.map((b) => ({ ...b, unlocked: b.progress >= b.target }))
}

export const routes = [
  {
    method: 'GET',
    path: 'badges',
    handler: async ({ db }) => json({ badges: await badgesFor(db) }),
  },
  {
    method: 'GET',
    path: 'progress',
    async handler({ db }) {
      const doc = await db.collection('progress').findOne({ id: PROGRESS_ID })
      return json({ progress: clean1(doc) || seed.progress, badges: await badgesFor(db) })
    },
  },
  {
    method: 'POST',
    path: 'progress/complete',
    async handler({ db, request }) {
      const body = await readJson(request)
      const lesson = await db.collection('lessons').findOne({ id: body.lessonId })
      if (!lesson) throw new ApiError(404, 'Lesson not found')

      const p = (await db.collection('progress').findOne({ id: PROGRESS_ID })) || { ...seed.progress }
      const completed = p.completedLessons || []
      if (completed.includes(lesson.id)) {
        return json({ already: true, awarded: 0, streakIncreased: false, progress: clean1(p), badges: await badgesFor(db) })
      }

      const last = p.lastCompletedAt ? new Date(p.lastCompletedAt) : null
      const sameDay = Boolean(last) && new Date().toDateString() === last.toDateString()
      const awarded = lesson.points || 10
      const update = {
        completedLessons: [...completed, lesson.id],
        streak: sameDay ? p.streak || 0 : (p.streak || 0) + 1,
        points: (p.points || 0) + awarded,
        lastCompletedAt: new Date().toISOString(),
      }
      await db.collection('progress').updateOne({ id: PROGRESS_ID }, { $set: update }, { upsert: true })
      const updated = await db.collection('progress').findOne({ id: PROGRESS_ID })
      return json({ already: false, awarded, streakIncreased: !sameDay, progress: clean1(updated), badges: await badgesFor(db) })
    },
  },
]
