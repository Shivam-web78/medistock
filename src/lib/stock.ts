const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')
export const LOW_STOCK_DEFAULT = Number(import.meta.env.VITE_LOW_STOCK_DEFAULT) || 10

export type StockStatus = 'expired' | 'out' | 'low' | 'ok'

export function startOfToday(): Date { const d = new Date(); d.setHours(0, 0, 0, 0); return d }
export function addDays(d: Date, n: number): Date { const x = new Date(d); x.setDate(x.getDate() + n); return x }

/** A batch is valid through its expiry date; it is expired from the next day. */
export function batchStatus(quantity: number, expiry: string, threshold = LOW_STOCK_DEFAULT): StockStatus {
  if (new Date(expiry) < startOfToday()) return 'expired'
  if (quantity <= 0) return 'out'
  if (quantity <= threshold) return 'low'
  return 'ok'
}

export function daysToExpiry(expiry: string): number {
  return Math.ceil((new Date(expiry).getTime() - startOfToday().getTime()) / 86400000)
}

/** Identity of one medicine batch. Used with a unique index so duplicates are rejected by the database itself. */
export function makeUniqueKey(sku: string | undefined, medicineName: string, batchNo: string): string {
  return `${norm(sku || medicineName)}|${norm(batchNo)}`.slice(0, 255)
}

export const STATUS_LABEL: Record<StockStatus, string> = { expired: 'Expired', out: 'Out of stock', low: 'Low stock', ok: 'In stock' }
export const STATUS_STYLE: Record<StockStatus, string> = {
  expired: 'bg-red-100 text-red-700', out: 'bg-red-50 text-red-600', low: 'bg-amber-100 text-amber-800', ok: 'bg-emerald-100 text-emerald-800',
}

/** Identity of a medicine (all its batches share it). */
export function makeMedKey(sku: string | undefined, medicineName: string): string { return norm(sku || medicineName).slice(0, 255) }
