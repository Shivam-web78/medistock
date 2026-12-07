import * as XLSX from 'xlsx'
import { COL, DB, ID, Query, databases, type Batch } from './appwrite'
import { writeAudit } from './audit'
import { syncMedicines, rebuildPublicCatalog } from './catalog'
import type { Settings } from './settings'
import { makeMedKey, makeUniqueKey } from './stock'

export const MAX_BYTES = 5_000_000
export const MAX_ROWS = 20_000
export type FieldKey = 'medicineName' | 'genericName' | 'brandName' | 'sku' | 'batchNo' | 'manufacturer' | 'category' | 'quantity' | 'purchasePrice' | 'ptr' | 'ptc' | 'mrp' | 'mfgDate' | 'expiry'
export const FIELDS: { key: FieldKey; label: string; req?: boolean; syn: string[] }[] = [
  { key: 'medicineName', label: 'Medicine Name', req: true, syn: ['medicine name', 'medicine', 'name', 'item', 'item name', 'product', 'product name', 'drug name'] },
  { key: 'genericName', label: 'Generic Name', syn: ['generic name', 'generic', 'salt', 'salt name', 'composition'] },
  { key: 'brandName', label: 'Brand Name', syn: ['brand name', 'brand'] },
  { key: 'sku', label: 'Medicine Code', syn: ['medicine code', 'code', 'sku', 'item code', 'product code'] },
  { key: 'batchNo', label: 'Batch Number', req: true, syn: ['batch number', 'batch no', 'batch', 'batchno', 'lot', 'lot no'] },
  { key: 'manufacturer', label: 'Manufacturer', syn: ['manufacturer', 'mfr', 'company', 'mfg', 'marketer'] },
  { key: 'category', label: 'Category', syn: ['category', 'type', 'form'] },
  { key: 'quantity', label: 'Quantity', req: true, syn: ['quantity', 'qty', 'stock', 'units', 'balance'] },
  { key: 'purchasePrice', label: 'Purchase Price', syn: ['purchase price', 'purchase rate', 'cost'] },
  { key: 'ptr', label: 'PTR (Price to Retail)', syn: ['ptr', 'price to retail', 'ptr price to retail'] },
  { key: 'ptc', label: 'PTC (Price to Consumer)', syn: ['ptc', 'price to consumer', 'ptc price to consumer'] },
  { key: 'mrp', label: 'MRP', req: true, syn: ['mrp', 'max retail price', 'price'] },
  { key: 'mfgDate', label: 'Manufacturing Date', syn: ['manufacturing date', 'mfg date', 'mfd', 'mfg dt'] },
  { key: 'expiry', label: 'Expiry Date', req: true, syn: ['expiry date', 'expiry', 'exp', 'exp date', 'expiry dt'] },
]
export type Mapping = Record<FieldKey, number>

const nz = (s: unknown) => String(s ?? '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
export async function sha256(buf: ArrayBuffer | string) {
  const b = await crypto.subtle.digest('SHA-256', typeof buf === 'string' ? new TextEncoder().encode(buf) : buf)
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('')
}

export function autoMap(headers: string[]): Mapping {
  const h = headers.map(nz); const m = {} as Mapping
  for (const f of FIELDS) { let i = -1; for (const s of f.syn) { i = h.indexOf(s); if (i >= 0) break } m[f.key] = i }
  return m
}

/** Returns the grid of a worksheet: first non-empty row = headers. */
export function sheetGrid(wb: XLSX.WorkBook, name: string): { headers: string[]; data: unknown[][] } {
  const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: false })
  const hi = aoa.findIndex((r) => r.some((c) => String(c).trim() !== ''))
  if (hi < 0) return { headers: [], data: [] }
  return { headers: aoa[hi].map((c) => String(c).trim()), data: aoa.slice(hi + 1) }
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const yr = (v: number) => (v < 100 ? 2000 + v : v)
const mk = (y: number, m: number, d: number) => { const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t : null }
const eom = (y: number, m: number) => (m >= 1 && m <= 12 ? new Date(Date.UTC(y, m, 0)) : null)
/** Month/year expiries such as 12/2027 or Dec-27 mean the last day of that month. Day-first for dd/mm/yyyy (India). */
export function parseDate(v: unknown): Date | null {
  if (v instanceof Date) return isNaN(+v) ? null : new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate()))
  if (typeof v === 'number') { const d = new Date(Math.round((v - 25569) * 86400000)); return isNaN(+d) ? null : d }
  const s = String(v ?? '').trim(); if (!s) return null
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/); if (m) return mk(+m[1], +m[2], +m[3])
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/); if (m) return mk(yr(+m[3]), +m[2], +m[1])
  m = s.match(/^(\d{1,2})[-/.](\d{2,4})$/); if (m) return eom(yr(+m[2]), +m[1])
  m = s.match(/^(\d{4})[-/.](\d{1,2})$/); if (m) return eom(+m[1], +m[2])
  m = s.match(/^([A-Za-z]{3,9})[-\s./']*(\d{2,4})$/); if (m) { const i = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()); return i >= 0 ? eom(yr(+m[2]), i + 1) : null }
  return null
}
const parseNum = (v: unknown): number | null => { if (typeof v === 'number') return v; const s = String(v ?? '').replace(/[₹,\s]|rs\.?/gi, ''); return s === '' ? null : /^-?\d*\.?\d+$/.test(s) ? Number(s) : NaN }

export type RowData = { medicineName: string; genericName?: string; brandName?: string; sku?: string; batchNo: string; manufacturer?: string; category?: string; quantity: number; purchasePrice?: number; ptr?: number; ptc?: number; mrp: number; mfgDate?: string; expiry: string }
export type Row = { rowNo: number; cells: string[]; data?: RowData; errors: string[]; key?: string; medKey?: string; state: 'new' | 'exists' | 'dupFile' | 'invalid' }

export function validateRows(grid: unknown[][], map: Mapping): Row[] {
  const get = (r: unknown[], k: FieldKey) => (map[k] >= 0 ? r[map[k]] : '')
  const txt = (r: unknown[], k: FieldKey, max: number) => String(get(r, k) ?? '').trim().slice(0, max) || undefined
  return grid.map((r, i): Row => {
    const errors: string[] = []
    const medicineName = txt(r, 'medicineName', 255), batchNo = txt(r, 'batchNo', 100)
    if (!medicineName || medicineName.length < 2) errors.push('Medicine name is missing')
    if (!batchNo) errors.push('Batch number is missing')
    const q = parseNum(get(r, 'quantity')); if (q === null || Number.isNaN(q)) errors.push('Quantity is missing or not a number'); else if (q < 0) errors.push('Quantity is negative'); else if (!Number.isInteger(q)) errors.push('Quantity must be a whole number')
    const mrp = parseNum(get(r, 'mrp')); if (mrp === null || Number.isNaN(mrp)) errors.push('MRP is missing or not a number'); else if (mrp < 0) errors.push('MRP is negative')
    const pp = parseNum(get(r, 'purchasePrice')); if (pp !== null && (Number.isNaN(pp) || pp < 0)) errors.push('Purchase price is invalid')
    const ptr = parseNum(get(r, 'ptr')); if (ptr !== null && (Number.isNaN(ptr) || ptr < 0)) errors.push('PTR is invalid')
    const ptc = parseNum(get(r, 'ptc')); if (ptc !== null && (Number.isNaN(ptc) || ptc < 0)) errors.push('PTC is invalid')
    const exp = parseDate(get(r, 'expiry')); if (!exp) errors.push('Expiry date is missing or invalid')
    const mfgRaw = get(r, 'mfgDate'); const mfg = String(mfgRaw ?? '').trim() === '' ? null : parseDate(mfgRaw)
    if (String(mfgRaw ?? '').trim() !== '' && !mfg) errors.push('Manufacturing date is invalid'); else if (mfg && exp && mfg > exp) errors.push('Manufacturing date is after expiry')
    const cells = r.map((c) => (c instanceof Date ? c.toLocaleDateString('en-IN') : String(c ?? '')))
    if (errors.length) return { rowNo: i + 2, cells, errors, state: 'invalid' }
    const sku = txt(r, 'sku', 100)
    return { rowNo: i + 2, cells, errors, state: 'new', key: makeUniqueKey(sku, medicineName!, batchNo!), medKey: makeMedKey(sku, medicineName!),
      data: { medicineName: medicineName!, genericName: txt(r, 'genericName', 255), brandName: txt(r, 'brandName', 255), sku, batchNo: batchNo!, manufacturer: txt(r, 'manufacturer', 255), category: txt(r, 'category', 100), quantity: q as number, purchasePrice: pp ?? undefined, ptr: ptr ?? undefined, ptc: ptc ?? undefined, mrp: mrp as number, mfgDate: mfg?.toISOString(), expiry: exp!.toISOString() } }
  })
}

/** Marks rows that repeat inside the file or already exist in the database. */
export async function classify(rows: Row[]): Promise<Map<string, { id: string; quantity: number }>> {
  const seen = new Set<string>(); const keys: string[] = []
  for (const r of rows) { if (r.state !== 'new') continue; if (seen.has(r.key!)) { r.state = 'dupFile'; r.errors.push('Repeated in this file (same medicine and batch)') } else { seen.add(r.key!); keys.push(r.key!) } }
  const existing = new Map<string, { id: string; quantity: number }>()
  for (let i = 0; i < keys.length; i += 100) {
    const res = await databases.listDocuments(DB, COL.batches, [Query.equal('uniqueKey', keys.slice(i, i + 100)), Query.select(['$id', 'uniqueKey', 'quantity']), Query.limit(100)])
    for (const d of res.documents) existing.set(d.uniqueKey as string, { id: d.$id, quantity: d.quantity as number })
  }
  for (const r of rows) if (r.state === 'new' && existing.has(r.key!)) r.state = 'exists'
  return existing
}

export type Mode = 'add' | 'skip' | 'update' | 'replace'
export type Summary = { importId: string; total: number; imported: number; updated: number; skipped: number; failed: number; duplicates: number; errors: { rowNo: number; reason: string; cells: string[] }[] }

export async function findPrevious(importKey: string) {
  const r = await databases.listDocuments(DB, COL.imports, [Query.equal('importKey', importKey), Query.limit(5)])
  return r.documents.find((d) => d.status === 'completed' || d.status === 'running')
}

export async function runImport(p: { rows: Row[]; mode: Mode; fileName: string; fileHash: string; sheet: string; userId: string; settings: Settings; onProgress: (done: number, total: number) => void }): Promise<Summary> {
  const importKey = (await sha256(`${p.fileHash}|${p.sheet}|${p.mode}`)).slice(0, 64)
  const hist = await databases.createDocument(DB, COL.imports, ID.unique(), { fileName: p.fileName.slice(0, 255), fileHash: p.fileHash, importKey, sheet: p.sheet.slice(0, 100), mode: p.mode, status: 'running', userId: p.userId, total: p.rows.length })
  const S: Summary = { importId: hist.$id, total: p.rows.length, imported: 0, updated: 0, skipped: 0, failed: 0, duplicates: 0, errors: [] }
  const fail = (r: Row, reason: string, kind: 'failed' | 'duplicates' = 'failed') => { S[kind]++; S.errors.push({ rowNo: r.rowNo, reason, cells: r.cells }) }
  const touched = new Set<string>(); let done = 0
  const move = (b: { id: string; name: string; delta: number; qty: number; reason: string; importId?: string }) =>
    databases.createDocument(DB, COL.movements, ID.unique(), { batchId: b.id, medicineName: b.name, delta: b.delta, newQuantity: b.qty, reason: b.reason, userId: p.userId, importId: b.importId })

  async function one(r: Row) {
    if (r.state === 'invalid') return fail(r, r.errors.join('; '))
    if (r.state === 'dupFile') return fail(r, r.errors.join('; '), 'duplicates')
    const d = r.data!
    const body = { ...d, mfgDate: d.mfgDate ?? null, uniqueKey: r.key!, medKey: r.medKey!, importId: S.importId }
    try {
      if (r.state === 'new') {
        try { const doc = await databases.createDocument(DB, COL.batches, ID.unique(), body); await move({ id: doc.$id, name: d.medicineName, delta: d.quantity, qty: d.quantity, reason: `Import ${S.importId}: opening stock`, importId: S.importId }); S.imported++; touched.add(r.medKey!) }
        catch (e) { if ((e as { code?: number }).code === 409) return p.mode === 'skip' ? void S.skipped++ : fail(r, 'This batch already exists', 'duplicates'); throw e }
        return
      }
      // batch already exists
      if (p.mode === 'skip') return void S.skipped++
      if (p.mode === 'add') return fail(r, 'This batch already exists', 'duplicates')
      const cur = (await databases.listDocuments(DB, COL.batches, [Query.equal('uniqueKey', r.key!), Query.limit(1)])).documents[0]
      if (!cur) return fail(r, 'Batch disappeared during import')
      const oldQ = cur.quantity as number; const newQ = p.mode === 'update' ? oldQ + d.quantity : d.quantity
      const patch: Record<string, unknown> = { quantity: newQ }
      if (d.ptr !== undefined) patch.ptr = d.ptr
      if (d.ptc !== undefined) patch.ptc = d.ptc
      await databases.updateDocument(DB, COL.batches, cur.$id, patch)
      await move({ id: cur.$id, name: d.medicineName, delta: newQ - oldQ, qty: newQ, reason: `Import ${S.importId}: ${p.mode === 'update' ? 'added to' : 'replaced'} stock`, importId: S.importId })
      S.updated++; touched.add(r.medKey!)
    } catch { fail(r, 'Could not be saved. Try again.') }
  }
  for (let i = 0; i < p.rows.length; i += 5) { await Promise.all(p.rows.slice(i, i + 5).map(one)); done = Math.min(i + 5, p.rows.length); p.onProgress(done, p.rows.length) }

  for (let i = 0; i < Math.min(S.errors.length, 500); i += 10)
    await Promise.all(S.errors.slice(i, i + 10).map((e) => databases.createDocument(DB, COL.importErrors, ID.unique(), { importId: S.importId, rowNo: e.rowNo, reason: e.reason.slice(0, 500), data: JSON.stringify(e.cells).slice(0, 4000) }))).catch(() => {})
  await databases.updateDocument(DB, COL.imports, S.importId, { status: 'completed', imported: S.imported, updated: S.updated, skipped: S.skipped, failed: S.failed, duplicates: S.duplicates })
  await writeAudit({ userId: p.userId, action: 'excel_import', recordId: S.importId, after: { file: p.fileName, mode: p.mode, imported: S.imported, updated: S.updated, skipped: S.skipped, failed: S.failed, duplicates: S.duplicates } }).catch(() => {})
  try { touched.size > 40 ? await rebuildPublicCatalog(p.settings) : await syncMedicines([...touched], p.settings) } catch { /* admin can use Rebuild in Shop settings */ }
  return S
}

/** Recovery: removes batches this import created and reverses its quantity changes. */
export async function undoImport(importId: string, userId: string, settings: Settings) {
  const created = await databases.listDocuments(DB, COL.batches, [Query.equal('importId', importId), Query.limit(100)])
  let createdAll = created.documents; let total = created.total
  while (createdAll.length < total) { const n = await databases.listDocuments(DB, COL.batches, [Query.equal('importId', importId), Query.limit(100), Query.offset(createdAll.length)]); createdAll = [...createdAll, ...n.documents]; if (!n.documents.length) break }
  const createdIds = new Set(createdAll.map((b) => b.$id))
  for (const b of createdAll) await databases.deleteDocument(DB, COL.batches, b.$id)
  const moves: { batchId: string; medicineName?: string; delta: number }[] = []
  for (let off = 0; ; off += 100) { const r = await databases.listDocuments(DB, COL.movements, [Query.equal('importId', importId), Query.limit(100), Query.offset(off)]); moves.push(...(r.documents as never[])); if (r.documents.length < 100) break }
  const keys: (string | undefined)[] = createdAll.map((b) => b.medKey as string)
  for (const m of moves) {
    if (createdIds.has(m.batchId)) continue
    try {
      const cur = (await databases.getDocument(DB, COL.batches, m.batchId)) as unknown as Batch; const q = Math.max(0, cur.quantity - m.delta)
      await databases.updateDocument(DB, COL.batches, cur.$id, { quantity: q })
      await databases.createDocument(DB, COL.movements, ID.unique(), { batchId: cur.$id, medicineName: cur.medicineName, delta: q - cur.quantity, newQuantity: q, reason: `Undo import ${importId}`, userId })
      keys.push(cur.medKey)
    } catch { /* batch was deleted since */ }
  }
  await databases.updateDocument(DB, COL.imports, importId, { status: 'rolled_back' })
  await writeAudit({ userId, action: 'excel_import_undo', recordId: importId, reason: `Removed ${createdAll.length} batches, reversed ${moves.length - createdAll.length} quantity changes` })
  try { await syncMedicines(keys, settings) } catch { /* use Rebuild in Shop settings */ }
  return { removed: createdAll.length }
}
