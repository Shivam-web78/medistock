import { useCallback, useEffect, useState } from 'react'
import { Download, FileText } from 'lucide-react'
import { toast } from 'sonner'
import { COL, DB, Query, databases, type Batch } from '../lib/appwrite'
import { fetchAll } from '../lib/catalog'
import { downloadXlsx, makePdf } from '../lib/export'
import { ALERTS, BATCH_HEAD, alertQueries, batchRow, type AlertKind } from '../lib/reports'
import { useSettings } from '../lib/settings'
import { STATUS_LABEL, STATUS_STYLE, batchStatus, daysToExpiry } from '../lib/stock'

const PAGE = 20
export default function Alerts() {
  const { settings } = useSettings(); const th = settings.lowStockThreshold
  const [kind, setKind] = useState<AlertKind>('expired'); const [page, setPage] = useState(0)
  const [rows, setRows] = useState<Batch[]>([]); const [total, setTotal] = useState(0)
  const [counts, setCounts] = useState<Record<string, number>>({}); const [loading, setLoading] = useState(true); const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const r = await databases.listDocuments(DB, COL.batches, [...alertQueries(kind, th), Query.limit(PAGE), Query.offset(page * PAGE)])
      setRows(r.documents as unknown as Batch[]); setTotal(r.total)
    } catch { setError('Could not load alerts. Check your connection and try again.') } finally { setLoading(false) }
  }, [kind, page, th])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    Promise.all(ALERTS.map((a) => databases.listDocuments(DB, COL.batches, [...alertQueries(a.id, th).filter((x) => !x.includes('orderAsc') && !x.includes('orderDesc')), Query.limit(1)]).then((r) => [a.id, r.total] as const)))
      .then((e) => setCounts(Object.fromEntries(e))).catch(() => {})
  }, [th])

  async function exportAs(f: 'xlsx' | 'pdf') {
    try {
      const all = await fetchAll<Batch>(COL.batches, alertQueries(kind, th)); const label = ALERTS.find((a) => a.id === kind)!.label
      const body = all.map((b) => batchRow(b, th))
      if (f === 'xlsx') downloadXlsx(BATCH_HEAD, body, `${kind}-alerts.xlsx`, label)
      else makePdf({ shop: settings.shopName, title: label, head: BATCH_HEAD, rows: body, summary: [['Batches', all.length]] }).save(`${kind}-alerts.pdf`)
    } catch { toast.error('Could not export. Please try again.') }
  }
  const pages = Math.max(1, Math.ceil(total / PAGE))
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="font-display text-2xl font-bold text-forest-800">Expiry and stock alerts</h1>
        <div className="flex gap-2"><button className="btn-ghost" onClick={() => exportAs('xlsx')}><Download size={16} /> Excel</button><button className="btn-ghost" onClick={() => exportAs('pdf')}><FileText size={16} /> PDF</button></div></div>
      <div className="flex flex-wrap gap-2">{ALERTS.map((a) => <button key={a.id} onClick={() => { setKind(a.id); setPage(0) }} className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${kind === a.id ? 'border-forest-700 bg-forest-700 text-white' : 'border-stone-300 bg-white'}`}>{a.label} <span className="opacity-70">({counts[a.id] ?? '…'})</span></button>)}</div>
      {error ? <div className="panel text-red-700">{error} <button className="btn-ghost ml-3" onClick={load}>Retry</button></div> : (
        <div className="panel overflow-x-auto p-0"><table className="w-full text-left text-sm">
          <thead className="bg-forest-50"><tr>{['Medicine', 'Batch', 'Qty', 'Expiry', 'Days left', 'Status'].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-stone-100">{loading ? <tr><td colSpan={6} className="px-4 py-6"><div className="h-4 animate-pulse rounded bg-stone-200" /></td></tr>
            : rows.length === 0 ? <tr><td colSpan={6} className="px-4 py-10 text-center text-stone-500">Nothing here. Your stock is in good shape for this alert.</td></tr>
            : rows.map((b) => { const st = batchStatus(b.quantity, b.expiry, th); return <tr key={b.$id}><td className="px-4 py-3 font-semibold">{b.medicineName}</td><td className="px-4 py-3">{b.batchNo}</td><td className="px-4 py-3">{b.quantity}</td>
              <td className="px-4 py-3">{new Date(b.expiry).toLocaleDateString('en-IN')}</td><td className="px-4 py-3">{daysToExpiry(b.expiry)}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[st]}`}>{STATUS_LABEL[st]}</span></td></tr> })}</tbody></table></div>)}
      <div className="flex items-center justify-between text-sm"><span>{total} batches</span><div className="flex items-center gap-2"><button className="btn-ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page + 1} of {pages}</span><button className="btn-ghost" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button></div></div>
      <p className="text-xs text-stone-500">Alerts are shown here when you open this page. Email and SMS alerts are not set up.</p>
    </div>
  )
}
