// Runs every night so the public site never keeps showing a batch that has just expired.
// It rebuilds public_catalog from medicine_batches. It sends NO email or SMS.
import { createHash } from 'node:crypto'
import { Client, Databases, Query } from 'node-appwrite'

const DB = process.env.DATABASE_ID || 'medistock'
const hid = (k) => 'm' + createHash('sha1').update(k).digest('hex').slice(0, 30)

async function all(db, col, extra = []) {
  const out = []; let cursor
  for (;;) {
    const q = [...extra, Query.limit(100)]; if (cursor) q.push(Query.cursorAfter(cursor))
    const r = await db.listDocuments(DB, col, q); out.push(...r.documents)
    if (r.documents.length < 100) return out
    cursor = r.documents[r.documents.length - 1].$id
  }
}
async function upsert(db, col, id, data) {
  try { await db.updateDocument(DB, col, id, data) } catch (e) { if (e.code === 404) await db.createDocument(DB, col, id, data); else throw e }
}

export default async ({ req, res, log, error }) => {
  const client = new Client().setEndpoint(process.env.APPWRITE_FUNCTION_API_ENDPOINT).setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID).setKey(req.headers['x-appwrite-key'])
  const db = new Databases(client)
  try {
    let s = { lowStockThreshold: 10, publishMrp: false }
    try { s = { ...s, ...(await db.getDocument(DB, 'shop_settings', 'main')) } } catch { /* defaults */ }
    const th = s.lowStockThreshold || 10
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const groups = new Map()
    for (const b of await all(db, 'medicine_batches')) {
      const k = b.medKey || (b.sku || b.medicineName).trim().toLowerCase().replace(/\s+/g, ' ')
      ;(groups.get(k) || groups.set(k, []).get(k)).push(b)
    }
    const wanted = new Set()
    for (const [k, g] of groups) {
      const live = g.filter((b) => b.quantity > 0 && new Date(b.expiry) >= today)
      const units = live.reduce((t, b) => t + b.quantity, 0)
      const latest = [...g].sort((a, b) => b.$updatedAt.localeCompare(a.$updatedAt))[0]
      const id = hid(k); wanted.add(id)
      await upsert(db, 'public_catalog', id, {
        medicineName: latest.medicineName, genericName: latest.genericName || null, brandName: latest.brandName || null, category: latest.category || null, sku: latest.sku || null,
        availability: units === 0 ? 'unavailable' : units <= th ? 'limited' : 'available',
        mrp: s.publishMrp && live.length ? Math.max(...live.map((b) => b.mrp)) : null,
        liveUntil: live.length ? new Date(Math.min(...live.map((b) => new Date(b.expiry).getTime()))).toISOString() : null,
      })
    }
    for (const d of await all(db, 'public_catalog', [Query.select(['$id'])])) if (!wanted.has(d.$id)) await db.deleteDocument(DB, 'public_catalog', d.$id)
    try { await db.updateDocument(DB, 'public_shop', 'main', { catalogUpdatedAt: new Date().toISOString() }) } catch { /* shop not published yet */ }
    log(`Refreshed ${wanted.size} medicines`)
    return res.json({ ok: true, medicines: wanted.size })
  } catch (e) { error(String(e)); return res.json({ ok: false }, 500) }
}
