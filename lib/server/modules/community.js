import { ApiError, json, clean1, newId, readJson, isNonEmpty, isSafePhoto } from '../http'
import { seed } from '../seed'

const getOr404 = async (db, collection, id, label) => {
  const doc = await db.collection(collection).findOne({ id })
  if (!doc) throw new ApiError(404, `${label} not found`)
  return doc
}

const toggle = (doc, field, countField) => {
  const value = !doc[field]
  const update = { [field]: value }
  if (countField) update[countField] = Math.max(0, (doc[countField] || 0) + (value ? 1 : -1))
  return update
}

export const routes = [
  // ---- posts ----
  {
    method: 'POST',
    path: 'posts',
    async handler({ db, request }) {
      const body = await readJson(request)
      if (!isNonEmpty(body.text)) throw new ApiError(400, 'Write something before posting')
      if (body.photo && !isSafePhoto(body.photo)) throw new ApiError(400, 'Unsupported photo')
      const doc = {
        id: newId('post'),
        author: seed.demoUser.name,
        initials: seed.demoUser.initials,
        petName: seed.demoPet.name,
        neighborhood: seed.demoUser.neighborhood,
        createdAt: new Date().toISOString(),
        text: body.text.trim(),
        photo: body.photo || null,
        likes: 0,
        comments: 0,
        liked: false,
        saved: false,
        commentList: [],
        createdByDemoUser: true,
      }
      await db.collection('posts').insertOne({ ...doc })
      return json({ post: doc }, 201)
    },
  },
  {
    method: 'POST',
    path: 'posts/:id/like',
    async handler({ db, params }) {
      const post = await getOr404(db, 'posts', params.id, 'Post')
      await db.collection('posts').updateOne({ id: params.id }, { $set: toggle(post, 'liked', 'likes') })
      return json({ post: clean1(await db.collection('posts').findOne({ id: params.id })) })
    },
  },
  {
    method: 'POST',
    path: 'posts/:id/save',
    async handler({ db, params }) {
      const post = await getOr404(db, 'posts', params.id, 'Post')
      await db.collection('posts').updateOne({ id: params.id }, { $set: toggle(post, 'saved') })
      return json({ post: clean1(await db.collection('posts').findOne({ id: params.id })) })
    },
  },
  {
    method: 'POST',
    path: 'posts/:id/comments',
    async handler({ db, params, request }) {
      const body = await readJson(request)
      if (!isNonEmpty(body.text)) throw new ApiError(400, 'Comment cannot be empty')
      const post = await getOr404(db, 'posts', params.id, 'Post')
      const comment = { id: newId('c'), author: seed.demoUser.name, text: body.text.trim(), createdAt: new Date().toISOString() }
      await db
        .collection('posts')
        .updateOne({ id: params.id }, { $push: { commentList: comment }, $set: { comments: (post.comments || 0) + 1 } })
      return json({ post: clean1(await db.collection('posts').findOne({ id: params.id })) }, 201)
    },
  },

  // ---- questions ----
  {
    method: 'GET',
    path: 'questions/:id',
    async handler({ db, params }) {
      return json({ question: clean1(await getOr404(db, 'questions', params.id, 'Question')) })
    },
  },
  {
    method: 'POST',
    path: 'questions',
    async handler({ db, request }) {
      const body = await readJson(request)
      if (!isNonEmpty(body.title) || body.title.trim().length < 10) {
        throw new ApiError(400, 'Give your question a clear title (at least 10 characters)')
      }
      const doc = {
        id: newId('q'),
        title: body.title.trim(),
        body: body.body?.trim() || '',
        category: body.category || 'New Pet Owners',
        author: seed.demoUser.name,
        createdAt: new Date().toISOString(),
        votes: 0,
        voted: false,
        answers: [],
        createdByDemoUser: true,
      }
      await db.collection('questions').insertOne({ ...doc })
      return json({ question: doc }, 201)
    },
  },
  {
    method: 'POST',
    path: 'questions/:id/vote',
    async handler({ db, params }) {
      const q = await getOr404(db, 'questions', params.id, 'Question')
      await db.collection('questions').updateOne({ id: params.id }, { $set: toggle(q, 'voted', 'votes') })
      return json({ question: clean1(await db.collection('questions').findOne({ id: params.id })) })
    },
  },
  {
    method: 'POST',
    path: 'questions/:id/answers',
    async handler({ db, params, request }) {
      const body = await readJson(request)
      if (!isNonEmpty(body.body) || body.body.trim().length < 5) throw new ApiError(400, 'Write a bit more in your answer')
      await getOr404(db, 'questions', params.id, 'Question')
      const answer = {
        id: newId('a'),
        author: seed.demoUser.name,
        body: body.body.trim(),
        votes: 0,
        voted: false,
        accepted: false,
        createdAt: new Date().toISOString(),
      }
      await db.collection('questions').updateOne({ id: params.id }, { $push: { answers: answer } })
      return json({ question: clean1(await db.collection('questions').findOne({ id: params.id })) }, 201)
    },
  },
  {
    method: 'POST',
    path: 'questions/:id/answers/:answerId/vote',
    async handler({ db, params }) {
      const q = await getOr404(db, 'questions', params.id, 'Question')
      const answers = (q.answers || []).map((a) => {
        if (a.id !== params.answerId) return a
        const voted = !a.voted
        return { ...a, voted, votes: Math.max(0, (a.votes || 0) + (voted ? 1 : -1)) }
      })
      await db.collection('questions').updateOne({ id: params.id }, { $set: { answers } })
      return json({ question: clean1(await db.collection('questions').findOne({ id: params.id })) })
    },
  },
]
