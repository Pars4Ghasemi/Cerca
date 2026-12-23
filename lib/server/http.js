import { NextResponse } from 'next/server'

/** Error with an HTTP status; thrown by handlers and converted to a JSON response by the router. */
export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

export const json = (data, status = 200) => NextResponse.json(data, { status })

/** Short unique id with a readable prefix, e.g. `post-1a2b3c4d`. */
export const newId = (prefix) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`

/** Strip internal fields (`_id`, sandbox `sid`, `expireAt`) from a document (or list of documents) before returning it. */
export const clean = (docs) => docs.map(({ _id, sid, expireAt, ...rest }) => rest)
export const clean1 = (doc) => (doc ? clean([doc])[0] : null)

/** Escape user input for safe use inside a RegExp. */
export const escapeRegExp = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Parse a JSON request body. With `optional`, a missing or invalid body yields `{}`. */
export const MAX_BODY_CHARS = 600_000 // photos are downscaled client-side to well under this

export async function readJson(request, { optional = false } = {}) {
  const text = await request.text()
  if (text.length > MAX_BODY_CHARS) throw new ApiError(413, 'That request is too large')
  try {
    const body = JSON.parse(text)
    return body && typeof body === 'object' ? body : {}
  } catch {
    if (optional) return {}
    throw new ApiError(400, 'Request body must be valid JSON')
  }
}

/** Accept only inline images or http(s)/relative image URLs for user-supplied photos. */
export const isSafePhoto = (v) => typeof v === 'string' && /^(data:image\/(png|jpe?g|webp|gif);base64,|https:\/\/|\/)/.test(v)

export const isNonEmpty = (v) => typeof v === 'string' && v.trim().length > 0
