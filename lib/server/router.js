import { ApiError, json } from './http'

/**
 * Compile a pattern such as `posts/:id/like` into a matcher.
 * Returns the captured params, or null if the path does not match.
 */
export function compile(pattern) {
  const segments = pattern.split('/')
  return (parts) => {
    if (parts.length !== segments.length) return null
    const params = {}
    for (let i = 0; i < segments.length; i++) {
      if (segments[i].startsWith(':')) params[segments[i].slice(1)] = decodeURIComponent(parts[i])
      else if (segments[i] !== parts[i]) return null
    }
    return params
  }
}

/** Build a dispatcher from a list of `{ method, path, handler, seed? }` route definitions. */
export function createRouter(routes) {
  const table = routes.map((r) => ({ ...r, match: compile(r.path) }))
  return function resolve(method, parts) {
    for (const r of table) {
      if (r.method !== method) continue
      const params = r.match(parts)
      if (params) return { route: r, params }
    }
    return null
  }
}

/**
 * Run a resolved route and convert thrown errors into JSON error responses.
 * `prepare(route)` runs inside the error boundary and returns extra context (e.g. the database).
 */
export async function dispatch(resolved, ctx, path, prepare = async () => ({})) {
  try {
    if (!resolved) throw new ApiError(404, `Unknown route: /api/${path}`)
    const extra = await prepare(resolved.route)
    return await resolved.route.handler({ ...ctx, ...extra, params: resolved.params })
  } catch (err) {
    if (err instanceof ApiError) return json({ error: err.message }, err.status)
    console.error('API error', err)
    return json({ error: 'Internal server error' }, 500)
  }
}
