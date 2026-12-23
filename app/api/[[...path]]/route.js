import { getDb } from '@/lib/mongo'
import { createRouter, dispatch } from '@/lib/server/router'
import { ensureSeed } from '@/lib/server/seed'
import { ensureIndexes, ensureSandbox, chargeWrite, scopedDb, readSid, newSid, sidCookie, clientKey } from '@/lib/server/sandbox'
import * as catalog from '@/lib/server/modules/catalog'
import * as reports from '@/lib/server/modules/reports'
import * as community from '@/lib/server/modules/community'
import * as learning from '@/lib/server/modules/learning'
import * as services from '@/lib/server/modules/services'
import * as marketplace from '@/lib/server/modules/marketplace'
import * as ai from '@/lib/server/modules/ai'
import * as chat from '@/lib/server/modules/chat'

const resolve = createRouter([catalog, reports, community, learning, services, marketplace, ai, chat].flatMap((m) => m.routes))

async function handle(method, request, { params }) {
  const parts = (await params)?.path || []
  const resolved = resolve(method, parts)
  const existing = readSid(request)
  const sid = existing || newSid()

  const res = await dispatch(resolved, { request, query: new URL(request.url).searchParams }, parts.join('/'), async (route) => {
    const raw = await getDb()
    if (route.public) return { db: raw }
    await ensureIndexes(raw)
    await ensureSandbox(raw, sid, clientKey(request))
    if (method !== 'GET') await chargeWrite(raw, sid)
    const db = scopedDb(raw, sid)
    if (!route.skipSeed) await ensureSeed(db)
    return { db }
  })

  // Give new visitors their sandbox cookie once it has been created successfully.
  if (!existing && resolved && !resolved.route.public && res.status < 400) {
    res.headers.append('Set-Cookie', sidCookie(sid, new URL(request.url).protocol === 'https:'))
  }
  return res
}

export const GET = (request, ctx) => handle('GET', request, ctx)
export const POST = (request, ctx) => handle('POST', request, ctx)
