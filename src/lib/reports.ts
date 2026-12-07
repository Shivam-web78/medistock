import { COL, Query, type Batch } from './appwrite'
import { fetchAll } from './catalog'
import type { Cell } from './export'
import { STATUS_LABEL, addDays, batchStatus, startOfToday } from './stock'

export type AlertKind = 'low' | 'out' | 'e30' | 'e60' | 'e90' | 'expired'
export const ALERTS: { id: AlertKind; label: string }[] = [
  { id: 'expired', label: 'Expired' }, { id: 'e30', label: 'Expiring in 30 days' }, { id: 'e60', label: 'Expiring in 60 days' },
  { id: 'e90', label: 'Expiring in 90 days' }, { id: 'low', label: 'Low stock' }, { id: 'out', label: 'Out of stock' },
]
export function alertQueries(k: AlertKind, th: number): string[] {
  const today = startOfToday(); const iso = today.toISOString(); const live = Query.greaterThanEqual('expiry', iso)
  const soon = (n: number) => [Query.greaterThan('quantity', 0), live, Query.lessThanEqual('expiry', addDays(today, n).toISOString()), Query.orderAsc('expiry')]
  switch (k) {
    case 'expired': return [Query.lessThan('expiry', iso), Query.orderDesc('expiry')]
    case 'e30': return soon(30)
    case 'e60': return soon(60)
    case 'e90': return soon(90)
    case 'low': return [Query.greaterThan('quantity', 0), Query.lessThanEqual('quantity', th), live, Query.orderAsc('quantity')]
    case 'out': return [Query.equal('quantity', 0), live, Query.orderAsc('medicineName')]
  }
}

export type ReportType = 'inventory' | 'low' | 'out' | 'expiry' | 'expired' | 'movement' | 'imports'
export const REPORTS: { id: ReportType; label: string }[] = [
  { id: 'inventory', label: 'Complete inventory' }, { id: 'low', label: 'Low stock' }, { id: 'out', label: 'Out of stock' },
  { id: 'expiry', label: 'Expiry (expiring soon)' }, { id: 'expired', label: 'Expired medicines' }, { id: 'movement', label: 'Stock movement' }, { id: 'imports', label: 'Excel import history' },
]
export type ReportOpts = { category?: string; days?: number; from?: string; to?: string }
const d = (s?: string) => (s ? new Date(s).toLocaleDateString('en-IN') : '')

export const BATCH_HEAD = ['Medicine', 'Generic name', 'Category', 'Batch no.', 'Qty', 'MRP', 'Expiry', 'Status']
export const batchRow = (b: Batch, th: number): Cell[] => [b.medicineName, b.genericName || '', b.category || '', b.batchNo, b.quantity, `Rs ${b.mrp.toFixed(2)}`, d(b.expiry), STATUS_LABEL[batchStatus(b.quantity, b.expiry, th)]]

export async function buildReport(type: ReportType, o: ReportOpts, th: number) {
  const dateQ = (f: string) => [...(o.from ? [Query.greaterThanEqual(f, new Date(o.from).toISOString())] : []), ...(o.to ? [Query.lessThanEqual(f, new Date(`${o.to}T23:59:59`).toISOString())] : [])]
  const range = o.from || o.to ? `${o.from || 'start'} to ${o.to || 'today'}` : 'All dates'
  if (type === 'movement') {
    const r = await fetchAll<{ $createdAt: string; medicineName?: string; delta: number; newQuantity: number; reason: string; userId: string }>(COL.movements, [...dateQ('$createdAt'), Query.orderDesc('$createdAt')])
    return { title: 'Stock movement report', range, head: ['Date', 'Medicine', 'Change', 'New qty', 'Reason', 'Admin ID'], rows: r.map((m): Cell[] => [new Date(m.$createdAt).toLocaleString('en-IN'), m.medicineName || '', m.delta > 0 ? `+${m.delta}` : m.delta, m.newQuantity, m.reason, m.userId]), summary: [['Movements', r.length]] as [string, Cell][] }
  }
  if (type === 'imports') {
    const r = await fetchAll<{ $createdAt: string; fileName: string; mode: string; status: string; total: number; imported: number; updated: number; skipped: number; failed: number }>(COL.imports, [...dateQ('$createdAt'), Query.orderDesc('$createdAt')])
    return { title: 'Excel import history', range, head: ['Date', 'File', 'Mode', 'Status', 'Rows', 'Added', 'Updated', 'Skipped', 'Failed'], rows: r.map((m): Cell[] => [new Date(m.$createdAt).toLocaleString('en-IN'), m.fileName, m.mode, m.status, m.total, m.imported, m.updated, m.skipped, m.failed]), summary: [['Imports', r.length]] as [string, Cell][] }
  }
  const q: string[] = []
  if (o.category) q.push(Query.equal('category', o.category))
  const titles: Record<string, string> = { inventory: 'Complete inventory report', low: 'Low-stock report', out: 'Out-of-stock report', expiry: `Expiry report (next ${o.days || 90} days)`, expired: 'Expired medicine report' }
  if (type === 'low') q.push(...alertQueries('low', th))
  else if (type === 'out') q.push(...alertQueries('out', th))
  else if (type === 'expired') q.push(...alertQueries('expired', th))
  else if (type === 'expiry') q.push(...alertQueries(o.days === 30 ? 'e30' : o.days === 60 ? 'e60' : 'e90', th))
  else q.push(Query.orderAsc('medicineName'))
  const r = await fetchAll<Batch>(COL.batches, q)
  return { title: titles[type], range: 'As of ' + new Date().toLocaleDateString('en-IN'), head: BATCH_HEAD, rows: r.map((b) => batchRow(b, th)), summary: [['Batches', r.length], ['Total units', r.reduce((s, b) => s + b.quantity, 0)]] as [string, Cell][] }
}
