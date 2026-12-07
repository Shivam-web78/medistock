import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { COL, DB, Query, databases, type Batch } from '../lib/appwrite'
import { useAuth } from '../auth/AuthContext'
import { writeAudit, writeMovement } from '../lib/audit'
import { syncMedicines } from '../lib/catalog'
import { useSettings } from '../lib/settings'
import { STATUS_LABEL, STATUS_STYLE, batchStatus, startOfToday } from '../lib/stock'

const PAGE = 20
const SORTS: Record<string, (q?: string) => string> = {
  name: () => Query.orderAsc('medicineName'), qty: () => Query.orderAsc('quantity'), expiry: () => Query.orderAsc('expiry'), recent: () => Query.orderDesc('$updatedAt'),
}

export default function Inventory() {
  const { user } = useAuth(); const { settings } = useSettings(); const th = settings.lowStockThreshold
  const [sel, setSel] = useState<Set<string>>(new Set()); const [adj, setAdj] = useState(false)
  const [aMode, setAMode] = useState<'add' | 'subtract' | 'set'>('add'); const [aVal, setAVal] = useState(''); const [aWhy, setAWhy] = useState('')
  const [q, setQ] = useState(''); const [term, setTerm] = useState('')
  const [status, setStatus] = useState(''); const [sort, setSort] = useState('recent'); const [page, setPage] = useState(0)
  const [rows, setRows] = useState<Batch[]>([]); const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true); const [error, setError] = useState('')
  const [del, setDel] = useState<Batch | null>(null); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false)

  useEffect(() => { const t = setTimeout(() => { setTerm(q.trim()); setPage(0) }, 350); return () => clearTimeout(t) }, [q])

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const today = startOfToday().toISOString()
      const f: string[] = []
      if (term) f.push(Query.or([Query.search('medicineName', term), Query.search('genericName', term), Query.search('brandName', term), Query.equal('sku', term)]))
      if (status === 'expired') f.push(Query.lessThan('expiry', today))
      if (status === 'out') f.push(Query.equal('quantity', 0), Query.greaterThanEqual('expiry', today))
      if (status === 'low') f.push(Query.greaterThan('quantity', 0), Query.lessThanEqual('quantity', th), Query.greaterThanEqual('expiry', today))
      if (status === 'ok') f.push(Query.greaterThan('quantity', th), Query.greaterThanEqual('expiry', today))
      const r = await databases.listDocuments(DB, COL.batches, [...f, SORTS[sort](), Query.limit(PAGE), Query.offset(page * PAGE)])
      setRows(r.documents as unknown as Batch[]); setTotal(r.total); setSel(new Set())
    } catch { setError('Could not load medicines. Check your connection and try again.') }
    finally { setLoading(false) }
  }, [term, status, sort, page, th])
  useEffect(() => { load() }, [load])

  async function confirmDelete() {
    if (!del || !user) return
    if (reason.trim().length < 3) return toast.error('Enter a reason for deleting this batch.')
    setBusy(true)
    try {
      await databases.deleteDocument(DB, COL.batches, del.$id)
      await writeAudit({ userId: user.$id, action: 'batch_delete', recordId: del.$id, before: del, reason: reason.trim() })
      try { await syncMedicines([del.medKey], settings) } catch { toast.warning('Deleted, but the public list could not be refreshed. Use Rebuild public catalog in Shop settings.') }
      toast.success('Batch deleted'); setDel(null); setReason(''); load()
    } catch { toast.error('Could not delete. Please try again.') } finally { setBusy(false) }
  }

  async function applyAdjust() {
    if (!user) return
    const v = Number(aVal)
    if (!Number.isInteger(v) || v < 0) return toast.error('Enter a whole number, 0 or more.')
    if (aWhy.trim().length < 3) return toast.error('Enter a reason for this adjustment.')
    setBusy(true); let ok = 0, skipped = 0; const keys: (string | undefined)[] = []
    try {
      for (const id of sel) {
        const cur = (await databases.getDocument(DB, COL.batches, id)) as unknown as Batch
        const q = aMode === 'add' ? cur.quantity + v : aMode === 'subtract' ? cur.quantity - v : v
        if (q < 0 || q === cur.quantity) { skipped++; continue }
        await databases.updateDocument(DB, COL.batches, id, { quantity: q })
        await writeMovement({ batchId: id, medicineName: cur.medicineName, delta: q - cur.quantity, newQuantity: q, reason: aWhy.trim(), userId: user.$id })
        keys.push(cur.medKey); ok++
      }
      await writeAudit({ userId: user.$id, action: 'bulk_adjust', after: { ids: [...sel], mode: aMode, value: v, changed: ok }, reason: aWhy.trim() })
      try { await syncMedicines(keys, settings) } catch { toast.warning('Public list could not be refreshed. Use Rebuild public catalog in Shop settings.') }
      toast.success(`${ok} batches adjusted${skipped ? `, ${skipped} skipped (would go below zero or no change)` : ''}`)
      setAdj(false); setAVal(''); setAWhy(''); load()
    } catch { toast.error('The adjustment stopped part-way. Refresh to see which batches changed.'); load() } finally { setBusy(false) }
  }
  const pages = Math.max(1, Math.ceil(total / PAGE))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-forest-800">Inventory</h1>
        <div className="flex gap-2">{sel.size > 0 && <button className="btn-ghost" onClick={() => setAdj(true)}>Adjust stock ({sel.size})</button>}<Link to="/admin/inventory/add" className="btn"><Plus size={16} /> Add medicine</Link></div>
      </div>
      <div className="panel grid gap-3 md:grid-cols-[1fr_180px_180px]">
        <div className="relative"><Search size={16} className="absolute left-3 top-3 text-stone-400" />
          <input className="input pl-9" placeholder="Search name, generic, brand or code" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search medicines" /></div>
        <select className="input" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0) }} aria-label="Filter by stock status">
          <option value="">All stock</option><option value="ok">In stock</option><option value="low">Low stock</option><option value="out">Out of stock</option><option value="expired">Expired</option></select>
        <select className="input" value={sort} onChange={(e) => { setSort(e.target.value); setPage(0) }} aria-label="Sort">
          <option value="recent">Recently updated</option><option value="name">Name</option><option value="qty">Quantity</option><option value="expiry">Expiry date</option></select>
      </div>
      {error ? <div className="panel text-red-700">{error} <button className="btn-ghost ml-3" onClick={load}>Retry</button></div> : (
        <div className="panel overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="bg-forest-50 text-stone-600"><tr><th className="px-4 py-3"><input type="checkbox" aria-label="Select all on this page" checked={rows.length > 0 && sel.size === rows.length} onChange={(e) => setSel(e.target.checked ? new Set(rows.map((r) => r.$id)) : new Set())} /></th>{['Medicine', 'Batch', 'Qty', 'MRP', 'Expiry', 'Status', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-stone-100">
              {loading ? Array.from({ length: 5 }).map((_, i) => <tr key={i}><td colSpan={8} className="px-4 py-4"><div className="h-4 animate-pulse rounded bg-stone-200" /></td></tr>)
                : rows.length === 0 ? <tr><td colSpan={8} className="px-4 py-10 text-center text-stone-500">No medicines match. {total === 0 && !term && !status ? 'Add your first batch to get started.' : 'Try a different search or filter.'}</td></tr>
                : rows.map((b) => { const st = batchStatus(b.quantity, b.expiry, th); return (
                  <tr key={b.$id}>
                    <td className="px-4 py-3"><input type="checkbox" aria-label={`Select ${b.medicineName}`} checked={sel.has(b.$id)} onChange={(e) => { const n = new Set(sel); e.target.checked ? n.add(b.$id) : n.delete(b.$id); setSel(n) }} /></td>
                    <td className="px-4 py-3"><div className="font-semibold">{b.medicineName}</div><div className="text-xs text-stone-500">{[b.genericName, b.manufacturer].filter(Boolean).join(' · ')}</div></td>
                    <td className="px-4 py-3">{b.batchNo}</td><td className="px-4 py-3 font-semibold">{b.quantity}</td>
                    <td className="px-4 py-3">₹{b.mrp.toFixed(2)}</td><td className="px-4 py-3">{new Date(b.expiry).toLocaleDateString('en-IN')}</td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[st]}`}>{STATUS_LABEL[st]}</span></td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <Link to={`/admin/inventory/${b.$id}`} className="btn-ghost mr-2 px-2 py-1" aria-label="Edit"><Pencil size={14} /></Link>
                      <button className="btn-ghost px-2 py-1 text-red-600" aria-label="Delete" onClick={() => setDel(b)}><Trash2 size={14} /></button></td>
                  </tr>) })}
            </tbody>
          </table>
        </div>)}
      <div className="flex items-center justify-between text-sm text-stone-600">
        <span>{total.toLocaleString('en-IN')} batches</span>
        <div className="flex items-center gap-2"><button className="btn-ghost" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</button>
          <span>Page {page + 1} of {pages}</span><button className="btn-ghost" disabled={page + 1 >= pages} onClick={() => setPage((p) => p + 1)}>Next</button></div>
      </div>
      {adj && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl bg-white p-6">
            <h2 className="text-lg font-bold">Adjust stock for {sel.size} batches</h2>
            <select className="input mt-4" value={aMode} onChange={(e) => setAMode(e.target.value as 'add')} aria-label="Adjustment type"><option value="add">Add units</option><option value="subtract">Remove units</option><option value="set">Set quantity to</option></select>
            <input className="input mt-3" type="number" min={0} value={aVal} onChange={(e) => setAVal(e.target.value)} placeholder="Units" aria-label="Units" />
            <input className="input mt-3" value={aWhy} onChange={(e) => setAWhy(e.target.value)} placeholder="Reason, for example: stock count correction" aria-label="Reason" />
            <p className="mt-2 text-xs text-stone-500">Batches that would go below zero are skipped. Each change is recorded with your name and reason.</p>
            <div className="mt-5 flex justify-end gap-2"><button className="btn-ghost" onClick={() => setAdj(false)}>Cancel</button><button className="btn" disabled={busy} onClick={applyAdjust}>{busy ? 'Applying…' : 'Apply adjustment'}</button></div>
          </div>
        </div>)}
      {del && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-xl bg-white p-6">
            <h2 className="text-lg font-bold">Delete this batch?</h2>
            <p className="mt-1 text-sm text-stone-600">{del.medicineName}, batch {del.batchNo} ({del.quantity} units). A copy is kept in the audit log.</p>
            <label className="label mt-4" htmlFor="why">Reason</label>
            <input id="why" className="input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: damaged stock, wrong entry" />
            <div className="mt-5 flex justify-end gap-2"><button className="btn-ghost" onClick={() => { setDel(null); setReason('') }}>Cancel</button>
              <button className="btn-danger" disabled={busy} onClick={confirmDelete}>{busy ? 'Deleting…' : 'Delete batch'}</button></div>
          </div>
        </div>)}
    </div>
  )
}
