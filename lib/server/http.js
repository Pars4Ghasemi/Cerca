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

/** Strip Mongo's `_id` from a document (or list of documents) before returning it. */
export const clean = (docs) => docs.map(({ _id, ...rest }) => rest)
export const clean1 = (doc) => (doc ? clean([doc])[0] : null)

/** Escape user input for safe use inside a RegExp. */
export const escapeRegExp = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Parse a JSON request body. With `optional`, a missing or invalid body yields `{}`. */
export async function readJson(request, { optional = false } = {}) {
  try {
    const body = await request.json()
    return body && typeof body === 'object' ? body : {}
  } catch {
    if (optional) return {}
    throw new ApiError(400, 'Request body must be valid JSON')
  }
}

export const isNonEmpty = (v) => typeof v === 'string' && v.trim().length > 0
