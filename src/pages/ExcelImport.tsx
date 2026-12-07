import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, CheckCircle2, Download, Undo2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import * as XLSX from 'xlsx'
import { useAuth } from '../auth/AuthContext'
import { COL, DB, Query, databases } from '../lib/appwrite'
import { downloadXlsx } from '../lib/export'
import { FIELDS, MAX_BYTES, MAX_ROWS, autoMap, classify, findPrevious, runImport, sha256, sheetGrid, undoImport, validateRows, type Mapping, type Mode, type Row, type Summary } from '../lib/importer'
import { useSettings } from '../lib/settings'

type Step = 'upload' | 'map' | 'preview' | 'confirm' | 'done'
const MODES: { id: Mode; title: string; hint: string }[] = [
  { id: 'add', title: 'Add new records only', hint: 'Batches that already exist are not changed and are listed in the error file.' },
  { id: 'skip', title: 'Skip duplicate records', hint: 'New batches are added. Existing batches are skipped without a warning.' },
  { id: 'update', title: 'Update existing batch quantities', hint: 'The file quantity is ADDED to the quantity already in stock. PTR/PTC are updated when supplied.' },
  { id: 'replace', title: 'Replace existing stock quantities', hint: 'The quantity in stock is SET to the file quantity. PTR/PTC are updated when supplied.' },
]
type Hist = { $id: string; $createdAt: string; fileName: string; mode: string; status: string; imported: number; updated: number; failed: number }

export default function ExcelImport() {
  const { user } = useAuth(); const { settings } = useSettings()
  const [step, setStep] = useState<Step>('upload'); const [busy, setBusy] = useState(false)
  const [file, setFile] = useState<{ name: string; hash: string } | null>(null); const [wb, setWb] = useState<XLSX.WorkBook | null>(null)
  const [sheet, setSheet] = useState(''); const [headers, setHeaders] = useState<string[]>([]); const [grid, setGrid] = useState<unknown[][]>([]); const [map, setMap] = useState<Mapping | null>(null)
  const [rows, setRows] = useState<Row[]>([]); const [mode, setMode] = useState<Mode>('skip'); const [problemsOnly, setProblemsOnly] = useState(true)
  const [ack, setAck] = useState(false); const [again, setAgain] = useState(false); const [prog, setProg] = useState<[number, number]>([0, 0]); const [sum, setSum] = useState<Summary | null>(null)
  const [hist, setHist] = useState<Hist[]>([]); const [dup, setDup] = useState('')

  const loadHist = useCallback(() => { databases.listDocuments(DB, COL.imports, [Query.orderDesc('$createdAt'), Query.limit(8)]).then((r) => setHist(r.documents as unknown as Hist[])).catch(() => {}) }, [])
  useEffect(() => { loadHist() }, [loadHist])

  function pickSheet(w: XLSX.WorkBook, name: string) {
    const g = sheetGrid(w, name); setSheet(name); setHeaders(g.headers); setGrid(g.data); setMap(autoMap(g.headers))
  }
  async function onFile(f?: File) {
    if (!f) return
    if (!/\.(xlsx|xls|csv)$/i.test(f.name)) return toast.error('Choose an .xlsx, .xls or .csv file.')
    if (f.size > MAX_BYTES) return toast.error('File is too large. The limit is 5 MB.')
    setBusy(true)
    try {
      const buf = await f.arrayBuffer(); const w = XLSX.read(buf, { type: 'array', cellDates: true })
      if (!w.SheetNames.length) throw new Error('empty')
      setFile({ name: f.name, hash: await sha256(buf) }); setWb(w); pickSheet(w, w.SheetNames[0]); setStep('map')
    } catch { toast.error('This file could not be read. Make sure it is a valid Excel or CSV file.') } finally { setBusy(false) }
  }
  async function check() {
    if (!map) return
    const missing = FIELDS.filter((f) => f.req && map[f.key] < 0).map((f) => f.label)
    if (missing.length) return toast.error(`Match these columns first: ${missing.join(', ')}`)
    if (grid.length === 0) return toast.error('This sheet has no data rows.')
    if (grid.length > MAX_ROWS) return toast.error(`This sheet has more than ${MAX_ROWS.toLocaleString('en-IN')} rows. Split the file and import in parts.`)
    setBusy(true)
    try { const r = validateRows(grid, map); await classify(r); setRows(r); setStep('preview') } catch { toast.error('Could not check the file against your stock. Try again.') } finally { setBusy(false) }
  }
  const n = (s: Row['state']) => rows.filter((r) => r.state === s).length
  async function goConfirm() {
    const key = (await sha256(`${file!.hash}|${sheet}|${mode}`)).slice(0, 64); const prev = await findPrevious(key).catch(() => undefined)
    setDup(prev ? `This exact file was already imported on ${new Date(prev.$createdAt).toLocaleString('en-IN')} (${prev.status}).` : ''); setAck(false); setAgain(false); setStep('confirm')
  }
  const changes = mode === 'update' || mode === 'replace'
  async function start() {
    if (!user || busy) return
    setBusy(true); setProg([0, rows.length])
    try { const s = await runImport({ rows, mode, fileName: file!.name, fileHash: file!.hash, sheet, userId: user.$id, settings, onProgress: (d, t) => setProg([d, t]) }); setSum(s); setStep('done'); loadHist() }
    catch { toast.error('The import stopped unexpectedly. Check Import history before trying again.'); loadHist() } finally { setBusy(false) }
  }
  const errorFile = () => sum && downloadXlsx([...headers, 'Row number', 'Reason'], sum.errors.map((e) => [...headers.map((_, i) => e.cells[i] ?? ''), e.rowNo, e.reason]), `import-errors-${sum.importId.slice(0, 6)}.xlsx`, 'Errors')
  async function undo(h: Hist) {
    if (!user || !confirm('Undo this import? Batches it added are deleted and quantities it changed are reversed. Stock changed since then may not be exact.')) return
    setBusy(true); try { const r = await undoImport(h.$id, user.$id, settings); toast.success(`Import undone (${r.removed} batches removed)`); loadHist() } catch { toast.error('Could not undo the import.') } finally { setBusy(false) }
  }
  const reset = () => { setStep('upload'); setFile(null); setWb(null); setRows([]); setSum(null) }
  const shown = (problemsOnly ? rows.filter((r) => r.state !== 'new') : rows).slice(0, 100)
  const pct = prog[1] ? Math.round((prog[0] / prog[1]) * 100) : 0

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <h1 className="font-display text-2xl font-bold text-forest-800">Excel import</h1>
      {step === 'upload' && <>
        <label className="panel flex cursor-pointer flex-col items-center gap-2 border-2 border-dashed py-12 text-center"><Upload className="text-forest-700" />
          <span className="font-semibold">{busy ? 'Reading file…' : 'Choose an Excel or CSV file'}</span><span className="text-sm text-stone-500">.xlsx, .xls or .csv, up to 5 MB. Columns: medicine name, generic name, brand, code, batch, manufacturer, category, quantity, purchase price, PTR, PTC, MRP, manufacturing date, expiry date.</span>
          <input type="file" className="sr-only" accept=".xlsx,.xls,.csv" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} /></label>
        <div className="panel"><h2 className="mb-2 font-semibold">Import history</h2>
          {hist.length === 0 ? <p className="text-sm text-stone-500">No imports yet.</p> : <ul className="divide-y divide-stone-100 text-sm">{hist.map((h) => <li key={h.$id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span><b>{h.fileName}</b> · {new Date(h.$createdAt).toLocaleString('en-IN')} · {h.mode} · {h.imported ?? 0} added, {h.updated ?? 0} updated, {h.failed ?? 0} failed</span>
            <span className="flex items-center gap-2"><span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs">{h.status}</span>{h.status === 'completed' && <button className="btn-ghost px-2 py-1" disabled={busy} onClick={() => undo(h)}><Undo2 size={14} /> Undo</button>}</span></li>)}</ul>}</div></>}

      {step === 'map' && map && wb && <div className="panel space-y-4">
        <div className="flex flex-wrap items-end gap-4"><div><div className="text-sm text-stone-500">File</div><div className="font-semibold">{file?.name}</div></div>
          {wb.SheetNames.length > 1 && <div><label className="label" htmlFor="sh">Worksheet</label><select id="sh" className="input" value={sheet} onChange={(e) => pickSheet(wb, e.target.value)}>{wb.SheetNames.map((s) => <option key={s}>{s}</option>)}</select></div>}
          <div className="text-sm text-stone-500">{grid.length.toLocaleString('en-IN')} data rows</div></div>
        <p className="text-sm text-stone-600">We matched the columns automatically. Fix any that are wrong. Required columns are marked *.</p>
        <div className="grid gap-3 md:grid-cols-2">{FIELDS.map((f) => <div key={f.key}><label className="label" htmlFor={f.key}>{f.label}{f.req && ' *'}</label>
          <select id={f.key} className="input" value={map[f.key]} onChange={(e) => setMap({ ...map, [f.key]: +e.target.value })}><option value={-1}>— not in my file —</option>{headers.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}</select></div>)}</div>
        <div className="flex justify-between"><button className="btn-ghost" onClick={reset}>Back</button><button className="btn" disabled={busy} onClick={check}>{busy ? 'Checking…' : 'Check rows'}</button></div></div>}

      {step === 'preview' && <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-5">{[['Total rows', rows.length], ['New batches', n('new')], ['Already in stock', n('exists')], ['Repeated in file', n('dupFile')], ['Invalid rows', n('invalid')]].map(([l, v]) => <div key={l} className="panel py-3"><div className="text-2xl font-bold">{v}</div><div className="text-xs text-stone-500">{l}</div></div>)}</div>
        <div className="panel"><div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">Preview</h2><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={problemsOnly} onChange={(e) => setProblemsOnly(e.target.checked)} /> Show only rows that need attention</label></div>
          <div className="overflow-x-auto"><table className="w-full text-left text-xs"><thead className="bg-forest-50"><tr><th className="p-2">Row</th><th className="p-2">Result</th>{headers.slice(0, 6).map((h, i) => <th key={i} className="p-2">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-stone-100">{shown.length === 0 ? <tr><td colSpan={8} className="p-4 text-center text-stone-500">No problems found.</td></tr> : shown.map((r) => <tr key={r.rowNo}><td className="p-2">{r.rowNo}</td>
              <td className="p-2"><span className={r.state === 'new' ? 'text-emerald-700' : r.state === 'exists' ? 'text-amber-700' : 'text-red-700'}>{{ new: 'New', exists: 'Already in stock', dupFile: 'Repeated in file', invalid: 'Invalid' }[r.state]}</span>{r.errors.length > 0 && <div className="text-red-600">{r.errors.join('; ')}</div>}</td>{r.cells.slice(0, 6).map((c, i) => <td key={i} className="p-2">{c}</td>)}</tr>)}</tbody></table></div>
          <p className="mt-2 text-xs text-stone-500">Showing up to 100 rows. Every row is checked.</p></div>
        <div className="panel"><h2 className="mb-2 font-semibold">What should happen to batches already in stock?</h2>
          {MODES.map((m) => <label key={m.id} className="flex gap-3 py-2"><input type="radio" name="mode" checked={mode === m.id} onChange={() => setMode(m.id)} /><span><b>{m.title}</b><br /><span className="text-sm text-stone-500">{m.hint}</span></span></label>)}</div>
        <div className="flex justify-between"><button className="btn-ghost" onClick={() => setStep('map')}>Back</button><button className="btn" disabled={n('new') + n('exists') === 0} onClick={goConfirm}>Continue</button></div></div>}

      {step === 'confirm' && <div className="panel space-y-4"><h2 className="text-lg font-semibold">Confirm import</h2>
        <ul className="list-disc space-y-1 pl-5 text-sm"><li><b>{n('new')}</b> new batches will be added.</li>
          <li><b>{n('exists')}</b> batches already in stock: {mode === 'update' ? 'quantities will be increased' : mode === 'replace' ? 'quantities will be replaced' : mode === 'skip' ? 'skipped' : 'left unchanged and reported'}.</li><li><b>{n('dupFile') + n('invalid')}</b> rows will not be imported. You can download them with the reasons afterwards.</li></ul>
        {dup && <p className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"><AlertTriangle size={18} className="shrink-0" />{dup}<label className="ml-2 flex items-center gap-1 whitespace-nowrap"><input type="checkbox" checked={again} onChange={(e) => setAgain(e.target.checked)} /> Import again</label></p>}
        {changes && n('exists') > 0 && <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={ack} onChange={(e) => setAck(e.target.checked)} /> I understand this will change the stock quantity of {n('exists')} existing batches. Every change is recorded and can be undone from Import history.</label>}
        {busy && <div><div className="h-2.5 rounded bg-stone-100"><div className="h-2.5 rounded bg-emerald-500" style={{ width: `${pct}%` }} /></div><p className="mt-1 text-sm text-stone-600">Importing… {prog[0]} of {prog[1]} rows. Keep this page open.</p></div>}
        <div className="flex justify-between"><button className="btn-ghost" disabled={busy} onClick={() => setStep('preview')}>Back</button>
          <button className="btn" disabled={busy || (!!dup && !again) || (changes && n('exists') > 0 && !ack)} onClick={start}>{busy ? 'Importing…' : 'Start import'}</button></div></div>}

      {step === 'done' && sum && <div className="space-y-4"><div className="panel flex items-center gap-3"><CheckCircle2 className="text-emerald-600" /><div><div className="font-semibold">Import finished</div><div className="text-sm text-stone-500">{file?.name}</div></div></div>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">{[['Total rows', sum.total], ['Imported', sum.imported], ['Updated', sum.updated], ['Skipped', sum.skipped], ['Failed', sum.failed], ['Duplicates', sum.duplicates]].map(([l, v]) => <div key={l} className="panel py-3"><div className="text-2xl font-bold">{v}</div><div className="text-xs text-stone-500">{l}</div></div>)}</div>
        <div className="flex flex-wrap gap-2">{sum.errors.length > 0 && <button className="btn-ghost" onClick={errorFile}><Download size={16} /> Download error file</button>}<button className="btn" onClick={reset}>Import another file</button></div></div>}
    </div>
  )
}
