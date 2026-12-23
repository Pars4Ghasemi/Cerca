import { ApiError, json, clean, clean1, readJson } from '../http'

const round2 = (n) => Math.round(n * 100) / 100

export async function cartPayload(db) {
  const doc = (await db.collection('cart').findOne({ id: 'cart' })) || { items: [] }
  const products = clean(await db.collection('products').find({}).toArray())
  const items = (doc.items || [])
    .map((i) => {
      const product = products.find((p) => p.id === i.productId)
      return product ? { productId: i.productId, qty: i.qty, product, lineTotal: round2(product.price * i.qty) } : null
    })
    .filter(Boolean)
  return {
    items,
    subtotal: round2(items.reduce((sum, i) => sum + i.lineTotal, 0)),
    count: items.reduce((sum, i) => sum + i.qty, 0),
  }
}

const saveItems = (db, items) => db.collection('cart').updateOne({ id: 'cart' }, { $set: { id: 'cart', items } }, { upsert: true })

/** Load the cart's items and the product named in the request body. */
async function cartContext(db, request) {
  const body = await readJson(request, { optional: true })
  const product = body.productId ? await db.collection('products').findOne({ id: body.productId }) : null
  if (!product) throw new ApiError(404, 'Product not found')
  const doc = (await db.collection('cart').findOne({ id: 'cart' })) || { items: [] }
  return { body, productId: product.id, items: doc.items || [] }
}

export const routes = [
  {
    method: 'GET',
    path: 'cart',
    handler: async ({ db }) => json({ cart: await cartPayload(db) }),
  },
  {
    method: 'POST',
    path: 'products/:id/favorite',
    async handler({ db, params }) {
      const product = await db.collection('products').findOne({ id: params.id })
      if (!product) throw new ApiError(404, 'Product not found')
      await db.collection('products').updateOne({ id: params.id }, { $set: { favorite: !product.favorite } })
      return json({ product: clean1(await db.collection('products').findOne({ id: params.id })) })
    },
  },
  {
    method: 'POST',
    path: 'cart/clear',
    async handler({ db }) {
      await saveItems(db, [])
      return json({ cart: await cartPayload(db) })
    },
  },
  {
    // `POST /api/cart` is an alias for add, kept for backwards compatibility.
    method: 'POST',
    path: 'cart',
    handler: (ctx) => addToCart(ctx),
  },
  { method: 'POST', path: 'cart/add', handler: (ctx) => addToCart(ctx) },
  {
    method: 'POST',
    path: 'cart/update',
    async handler({ db, request }) {
      const { body, productId, items } = await cartContext(db, request)
      const qty = Number(body.qty)
      if (body.qty == null || Number.isNaN(qty)) throw new ApiError(400, 'qty is required')
      const next = qty <= 0 ? items.filter((i) => i.productId !== productId) : items.map((i) => (i.productId === productId ? { ...i, qty } : i))
      await saveItems(db, next)
      return json({ cart: await cartPayload(db) })
    },
  },
  {
    method: 'POST',
    path: 'cart/remove',
    async handler({ db, request }) {
      const { productId, items } = await cartContext(db, request)
      await saveItems(db, items.filter((i) => i.productId !== productId))
      return json({ cart: await cartPayload(db) })
    },
  },
]

async function addToCart({ db, request }) {
  const { body, productId, items } = await cartContext(db, request)
  const qty = Math.max(1, Number(body.qty) || 1)
  const existing = items.find((i) => i.productId === productId)
  const next = existing ? items.map((i) => (i.productId === productId ? { ...i, qty: i.qty + qty } : i)) : [...items, { productId, qty }]
  await saveItems(db, next)
  return json({ cart: await cartPayload(db) }, 201)
}
