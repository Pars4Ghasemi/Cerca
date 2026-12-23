import { getDb } from '@/lib/mongo'
import { createRouter, dispatch } from '@/lib/server/router'
import { ensureSeed } from '@/lib/server/seed'
import * as catalog from '@/lib/server/modules/catalog'
import * as reports from '@/lib/server/modules/reports'
import * as community from '@/lib/server/modules/community'
import * as learning from '@/lib/server/modules/learning'
import * as services from '@/lib/server/modules/services'
import * as marketplace from '@/lib/server/modules/marketplace'
import * as ai from '@/lib/server/modules/ai'

const resolve = createRouter(
  [catalog, reports, community, learning, services, marketplace, ai].flatMap((m) => m.routes)
)

async function handle(method, request, { params }) {
  const parts = (await params)?.path || []
  const path = parts.join('/')
  const resolved = resolve(method, parts)
  return dispatch(resolved, { request, query: new URL(request.url).searchParams }, path, async (route) => {
    const db = await getDb()
    if (!route.skipSeed) await ensureSeed(db)
    return { db }
  })
}

export const GET = (request, ctx) => handle('GET', request, ctx)
export const POST = (request, ctx) => handle('POST', request, ctx)
