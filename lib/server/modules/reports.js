import { ApiError, json, clean, newId, readJson, escapeRegExp, isSafePhoto } from '../http'
import { seed } from '../seed'

const STATUSES = ['lost', 'found']

export const routes = [
  {
    method: 'GET',
    path: 'reports',
    async handler({ db, query }) {
      const status = query.get('status')
      const species = query.get('species')
      const filter = {}
      if (status && status !== 'all') filter.status = status
      if (species && species !== 'all') filter.species = new RegExp(`^${escapeRegExp(species)}$`, 'i')
      const docs = await db.collection('reports').find(filter).toArray()
      return json({ reports: clean(docs).sort((a, b) => new Date(b.dateTime) - new Date(a.dateTime)) })
    },
  },
  {
    method: 'POST',
    path: 'reports',
    async handler({ db, request }) {
      const body = await readJson(request)
      if (!STATUSES.includes(body.status)) throw new ApiError(400, 'status must be "lost" or "found"')
      if (body.lat == null || body.lng == null || Number.isNaN(Number(body.lat)) || Number.isNaN(Number(body.lng))) {
        throw new ApiError(400, 'A map location (lat/lng) is required')
      }
      if (body.photo && !isSafePhoto(body.photo)) throw new ApiError(400, 'Unsupported photo')
      const doc = {
        id: newId('rep'),
        status: body.status,
        petName: body.petName?.trim() ? body.petName.trim() : null,
        species: body.species || 'Other',
        breed: body.breed?.trim() || 'Unknown',
        color: body.color?.trim() || 'Not specified',
        size: body.size || 'Medium',
        neighborhood: body.neighborhood?.trim() || 'Berlin',
        lat: Number(body.lat),
        lng: Number(body.lng),
        distanceKm: body.distanceKm != null ? Number(body.distanceKm) : null,
        dateTime: body.dateTime || new Date().toISOString(),
        description: body.description?.trim() || '',
        note: body.note?.trim() || '',
        reporter: body.reporter || seed.demoUser.name,
        photo: body.photo || seed.demoPet.photo,
        contact: body.contact || 'In-app message',
        createdByDemoUser: true,
        createdAt: new Date().toISOString(),
      }
      await db.collection('reports').insertOne({ ...doc })
      return json({ report: doc }, 201)
    },
  },
  {
    method: 'POST',
    path: 'contacts',
    async handler({ db, request }) {
      const body = await readJson(request, { optional: true })
      const doc = {
        id: newId('msg'),
        reportId: body.reportId || null,
        to: body.to || null,
        kind: body.kind || 'sighting',
        message: body.message || '',
        from: seed.demoUser.name,
        createdAt: new Date().toISOString(),
      }
      await db.collection('contacts').insertOne({ ...doc })
      return json({ ok: true, contact: doc }, 201)
    },
  },
]
