import { COL, DB, Query, databases, type Batch } from './appwrite'
import type { Settings } from './settings'
import { makeMedKey, startOfToday } from './stock'

type Err = { code?: number }

async function sha(s: string) {
  const b = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('')
}
export const publicId = async (medKey: string) => 'm' + (await sha(medKey)).slice(0, 30)
export const publicBatchId = async (batchId: string) => 'b' + (await sha(batchId)).slice(0, 30)

async function upsert(col: string, id: string, data: Record<string, unknown>) {
  try { await databases.updateDocument(DB, col, id, data) }
  catch (e) { if ((e as Err).code === 404) await databases.createDocument(DB, col, id, data); else throw e }
}

export async function fetchAll<T = Record<string, unknown>>(col: string, queries: string[] = []): Promise<T[]> {
  const out: T[] = []; let cursor: string | undefined
  for (;;) {
    const q = [...queries, Query.limit(100)]; if (cursor) q.push(Query.cursorAfter(cursor))
    const r = await databases.listDocuments(DB, col, q)
    out.push(...(r.documents as unknown as T[]))
    if (r.documents.length < 100) return out
    cursor = r.documents[r.documents.length - 1].$id
  }
}

/** Public availability for one medicine, computed from ALL its batches. Expired or empty batches never count as available. */
export function buildEntry(batches: Batch[], s: Settings) {
  const today = startOfToday()
  const live = batches.filter((b) => b.quantity > 0 && new Date(b.expiry) >= today)
  const units = live.reduce((t, b) => t + b.quantity, 0)
  const latest = [...batches].sort((a, b) => b.$updatedAt.localeCompare(a.$updatedAt))[0]
  return {
    medicineName: latest.medicineName, genericName: latest.genericName || null, brandName: latest.brandName || null,
    category: latest.category || null, sku: latest.sku || null,
    availability: units === 0 ? 'unavailable' : units <= s.lowStockThreshold ? 'limited' : 'available',
    mrp: s.publishMrp && live.length ? Math.max(...live.map((b) => b.mrp)) : null,
    liveUntil: live.length ? new Date(Math.min(...live.map((b) => new Date(b.expiry).getTime()))).toISOString() : null,
  }
}

export function buildPublicBatch(batch: Batch, s: Settings, medicineId: string) {
  const unavailable = batch.quantity <= 0 || new Date(batch.expiry) < startOfToday()
  return {
    medicineId, medicineName: batch.medicineName, genericName: batch.genericName || null,
    brandName: batch.brandName || null, manufacturer: batch.manufacturer || null,
    batchNo: batch.batchNo, category: batch.category || null,
    availability: unavailable ? 'unavailable' : batch.quantity <= s.lowStockThreshold ? 'limited' : 'available',
    expiry: batch.expiry, ptr: batch.ptr ?? null, ptc: batch.ptc ?? null,
  }
}

export function shopPublic(s: Settings) {
  return {
    shopName: s.shopName, address: s.address || null, state: s.state || null, district: s.district || null, pin: s.pin || null, phone: s.phone || null, hours: s.hours || null,
    drugLicenceNo: s.showLicence ? s.drugLicenceNo || null : null, licenceValidity: s.showLicence ? s.licenceValidity || null : null,
    attachedHospital: s.attachedHospital || null, licenseeProprietor: s.licenseeProprietor || null, gstin: s.gstin || null, foodLicenseFssai: s.foodLicenseFssai || null,
    pharmacistName: s.showPharmacist ? s.pharmacistName || null : null, pharmacistRegNo: s.showPharmacist ? s.pharmacistRegNo || null : null,
    pharmacistDesignation: s.showPharmacist ? s.pharmacistDesignation || null : null,
    dispensingSupervision: s.dispensingSupervision || null, stockUpdatePolicy: s.stockUpdatePolicy || null,
    regulatoryAuthority: s.regulatoryAuthority || null, publicNotice: s.publicNotice || null, logoFileId: s.logoFileId || null,
  }
}

/** Refresh the public entry for one medicine after a stock change. */
export async function syncMedicine(medKey: string, s: Settings) {
  const id = await publicId(medKey)
  const batches = await fetchAll<Batch>(COL.batches, [Query.equal('medKey', medKey)])
  const medicineId = id
  if (batches.length === 0) {
    try { await databases.deleteDocument(DB, COL.publicCatalog, id) } catch { /* already gone */ }
    const oldRows = await fetchAll<{ $id: string }>(COL.publicBatches, [Query.equal('medicineId', medicineId), Query.select(['$id'])])
    for (const row of oldRows) await databases.deleteDocument(DB, COL.publicBatches, row.$id)
    return
  }
  const e = buildEntry(batches, s)
  await upsert(COL.publicCatalog, id, e)
  const keep = new Set<string>()
  for (const batch of batches) {
    const batchId = await publicBatchId(batch.$id)
    keep.add(batchId)
    await upsert(COL.publicBatches, batchId, buildPublicBatch(batch, s, medicineId))
  }
  const oldRows = await fetchAll<{ $id: string }>(COL.publicBatches, [Query.equal('medicineId', medicineId), Query.select(['$id'])])
  for (const row of oldRows) if (!keep.has(row.$id)) await databases.deleteDocument(DB, COL.publicBatches, row.$id)
  let cats: string[] = []
  try { cats = ((await databases.getDocument(DB, COL.publicShop, 'main')).categories as string[]) || [] } catch { /* first run */ }
  if (e.category && !cats.includes(e.category)) cats = [...cats, e.category].sort()
  await upsert(COL.publicShop, 'main', { ...shopPublic(s), categories: cats, catalogUpdatedAt: new Date().toISOString() })
}

export const syncMedicines = async (keys: (string | undefined)[], s: Settings) => {
  for (const k of new Set(keys.filter(Boolean) as string[])) await syncMedicine(k, s)
}

/** Rebuild the whole public catalog from inventory. Run after imports, settings changes, or daily. */
export async function rebuildPublicCatalog(s: Settings): Promise<{ medicines: number }> {
  const batches = await fetchAll<Batch>(COL.batches)
  const groups = new Map<string, Batch[]>()
  for (const b of batches) { const k = b.medKey || makeMedKey(b.sku, b.medicineName); (groups.get(k) || groups.set(k, []).get(k)!).push(b) }
  const wanted = new Map<string, ReturnType<typeof buildEntry>>()
  const medicineIds = new Map<string, string>()
  for (const [k, g] of groups) {
    const id = await publicId(k)
    medicineIds.set(k, id)
    wanted.set(id, buildEntry(g, s))
  }
  const ids = [...wanted.keys()]
  for (let i = 0; i < ids.length; i += 10) await Promise.all(ids.slice(i, i + 10).map((id) => upsert(COL.publicCatalog, id, wanted.get(id)!)))
  const existing = await fetchAll<{ $id: string }>(COL.publicCatalog, [Query.select(['$id'])])
  for (const d of existing) if (!wanted.has(d.$id)) await databases.deleteDocument(DB, COL.publicCatalog, d.$id)
  const wantedBatchIds = new Set<string>()
  const publicBatches = await Promise.all(batches.map(async (batch) => {
    const medKey = batch.medKey || makeMedKey(batch.sku, batch.medicineName)
    const medicineId = medicineIds.get(medKey) || await publicId(medKey)
    const batchId = await publicBatchId(batch.$id)
    wantedBatchIds.add(batchId)
    return { id: batchId, data: buildPublicBatch(batch, s, medicineId) }
  }))
  for (let i = 0; i < publicBatches.length; i += 10) await Promise.all(publicBatches.slice(i, i + 10).map(({ id, data }) => upsert(COL.publicBatches, id, data)))
  const existingBatches = await fetchAll<{ $id: string }>(COL.publicBatches, [Query.select(['$id'])])
  for (const batch of existingBatches) if (!wantedBatchIds.has(batch.$id)) await databases.deleteDocument(DB, COL.publicBatches, batch.$id)
  const categories = [...new Set([...wanted.values()].map((e) => e.category).filter(Boolean) as string[])].sort()
  await upsert(COL.publicShop, 'main', { ...shopPublic(s), categories, catalogUpdatedAt: new Date().toISOString() })
  return { medicines: ids.length }
}
