import { useState } from 'react'
import { FileDown, Printer } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '../auth/AuthContext'
import { writeAudit } from '../lib/audit'
import { makePdf } from '../lib/export'
import { REPORTS, buildReport, type ReportType } from '../lib/reports'
import { useSettings } from '../lib/settings'

export default function Reports() {
  const { user } = useAuth(); const { settings } = useSettings()
  const [type, setType] = useState<ReportType>('inventory'); const [category, setCategory] = useState(''); const [days, setDays] = useState(90)
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [busy, setBusy] = useState(false)
  const dated = type === 'movement' || type === 'imports'

  async function run(mode: 'download' | 'print') {
    setBusy(true)
    try {
      const r = await buildReport(type, { category: category.trim() || undefined, days, from, to }, settings.lowStockThreshold)
      if (r.rows.length === 0) { toast.info('No records match these filters.'); return }
      const doc = makePdf({ shop: settings.shopName, ...r })
      if (mode === 'print') { doc.autoPrint(); window.open(String(doc.output('bloburl')), '_blank') } else doc.save(`${type}-report-${new Date().toISOString().slice(0, 10)}.pdf`)
      if (user) writeAudit({ userId: user.$id, action: 'report_generate', after: { type, category, days, from, to, rows: r.rows.length } }).catch(() => {})
    } catch { toast.error('Could not create the report. Please try again.') } finally { setBusy(false) }
  }
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="font-display text-2xl font-bold text-forest-800">Stock reports</h1>
      <div className="panel grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2"><label className="label" htmlFor="t">Report</label><select id="t" className="input" value={type} onChange={(e) => setType(e.target.value as ReportType)}>{REPORTS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select></div>
        {!dated && <div><label className="label" htmlFor="c">Category (optional)</label><input id="c" className="input" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Tablet" /></div>}
        {type === 'expiry' && <div><label className="label" htmlFor="d">Expiring within</label><select id="d" className="input" value={days} onChange={(e) => setDays(+e.target.value)}><option value={30}>30 days</option><option value={60}>60 days</option><option value={90}>90 days</option></select></div>}
        {dated && <><div><label className="label" htmlFor="f">From</label><input id="f" type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></div><div><label className="label" htmlFor="to">To</label><input id="to" type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></div></>}
      </div>
      <div className="flex gap-2"><button className="btn" disabled={busy} onClick={() => run('download')}><FileDown size={16} /> {busy ? 'Preparing…' : 'Download PDF'}</button><button className="btn-ghost" disabled={busy} onClick={() => run('print')}><Printer size={16} /> Print</button></div>
      <p className="text-xs text-stone-500">PDFs show prices as "Rs" because the standard PDF font has no rupee symbol.</p>
    </div>
  )
}
