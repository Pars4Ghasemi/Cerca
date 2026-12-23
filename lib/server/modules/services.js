import { ApiError, json, newId, readJson, isNonEmpty } from '../http'
import { seed } from '../seed'

export const routes = [
  {
    method: 'POST',
    path: 'bookings',
    async handler({ db, request }) {
      const body = await readJson(request)
      const sitter = await db.collection('sitters').findOne({ id: body.sitterId })
      if (!sitter) throw new ApiError(404, 'Sitter not found')
      if (!body.date) throw new ApiError(400, 'Please choose a date')
      const doc = {
        id: newId('bk'),
        sitterId: sitter.id,
        sitterName: sitter.name,
        pet: body.pet || seed.demoPet.name,
        date: body.date,
        serviceType: body.serviceType || sitter.services?.[0] || 'Day visit',
        message: body.message?.trim() || '',
        from: seed.demoUser.name,
        status: 'requested',
        createdAt: new Date().toISOString(),
      }
      await db.collection('bookings').insertOne({ ...doc })
      return json({ booking: doc }, 201)
    },
  },
  {
    method: 'POST',
    path: 'interests',
    async handler({ db, request }) {
      const body = await readJson(request)
      const pet = await db.collection('rehoming').findOne({ id: body.petId })
      if (!pet) throw new ApiError(404, 'Listing not found')
      if (!isNonEmpty(body.message) || body.message.trim().length < 10) {
        throw new ApiError(400, 'Tell the current owner a little about yourself (at least 10 characters)')
      }
      const doc = {
        id: newId('int'),
        petId: pet.id,
        petName: pet.name,
        experience: body.experience || 'Not specified',
        homeSituation: body.homeSituation || 'Not specified',
        otherPets: body.otherPets || 'Not specified',
        message: body.message.trim(),
        from: seed.demoUser.name,
        status: 'sent',
        createdAt: new Date().toISOString(),
      }
      await db.collection('interests').insertOne({ ...doc })
      return json({ interest: doc }, 201)
    },
  },
]
