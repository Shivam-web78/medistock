import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Boxes, CalendarClock, PackageX, PackagePlus, Plus } from 'lucide-react'
import { COL, DB, Query, databases, type Batch } from '../lib/appwrite'
import { addDays, startOfToday } from '../lib/stock'
import { useSettings } from '../lib/settings'

type Stats = Record<string, number>

const count = async (queries: string[]) => (await databases.listDocuments(DB, COL.batches, [...queries, Query.limit(1)])).total

async function totalUnits(): Promise<number> {
  let sum = 0, cursor: string | undefined
  for (;;) {
    const q = [Query.select(['quantity']), Query.limit(100)]
    if (cursor) q.push(Query.cursorAfter(cursor))
    const r = await databases.listDocuments(DB, COL.batches, q)
    sum += r.documents.reduce((s, d) => s + (d.quantity as number), 0)
    if (r.documents.length < 100) return sum
    cursor = r.documents[r.documents.length - 1].$id
  }
}

export default function Dashboard() {
  const th = useSettings().settings.lowStockThreshold
  const [added, setAdded] = useState<Batch[]>([]); const [lowList, setLowList] = useState<Batch[]>([]); const [soon, setSoon] = useState<Batch[]>([]); const [synced, setSynced] = useState('')
  const [s, setS] = useState<Stats | null>(null)
  const [recent, setRecent] = useState<Batch[]>([])
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const today = startOfToday().toISOString()
      const inDays = (n: number) => addDays(startOfToday(), n).toISOString()
      const live = [Query.greaterThanEqual('expiry', today)]
      const expiring = (n: number) => [Query.greaterThan('quantity', 0), Query.greaterThanEqual('expiry', today), Query.lessThanEqual('expiry', inDays(n))]
      const [total, available, low, out, expired, e30, e60, e90, units, rec, rAdded, rLow, rSoon] = await Promise.all([
        count([]),
        count([Query.greaterThan('quantity', 0), ...live]),
        count([Query.greaterThan('quantity', 0), Query.lessThanEqual('quantity', th), ...live]),
        count([Query.equal('quantity', 0), ...live]),
        count([Query.lessThan('expiry', today)]),
        count(expiring(30)), count(expiring(60)), count(expiring(90)),
        totalUnits(),
        databases.listDocuments(DB, COL.batches, [Query.orderDesc('$updatedAt'), Query.limit(6)]),
        databases.listDocuments(DB, COL.batches, [Query.orderDesc('$createdAt'), Query.limit(5)]),
        databases.listDocuments(DB, COL.batches, [Query.greaterThan('quantity', 0), Query.lessThanEqual('quantity', th), ...live, Query.orderAsc('quantity'), Query.limit(5)]),
        databases.listDocuments(DB, COL.batches, [...expiring(30), Query.orderAsc('expiry'), Query.limit(5)]),
      ])
      setAdded(rAdded.documents as unknown as Batch[]); setLowList(rLow.documents as unknown as Batch[]); setSoon(rSoon.documents as unknown as Batch[])
      databases.getDocument(DB, COL.publicShop, 'main').then((d) => setSynced(d.catalogUpdatedAt as string)).catch(() => setSynced(''))
      setS({ total, available, low, out, expired, e30, e60, e90, units })
      setRecent(rec.documents as unknown as Batch[])
    } catch { setError('Could not load inventory figures. Check your connection and try again.') }
  }, [th])
  useEffect(() => { load() }, [load])

  if (error) return <div className="panel text-red-700">{error} <button className="btn-ghost ml-3" onClick={load}>Retry</button></div>
  if (!s) return <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-stone-200" />)}</div>

  const cards = [
    { label: 'Medicine batches', v: s.total, icon: Boxes, tone: 'text-forest-700' },
    { label: 'Units in stock', v: s.units, icon: PackagePlus, tone: 'text-forest-700' },
    { label: 'Available batches', v: s.available, icon: Boxes, tone: 'text-emerald-600' },
    { label: 'Low stock', v: s.low, icon: AlertTriangle, tone: 'text-amber-600' },
    { label: 'Out of stock', v: s.out, icon: PackageX, tone: 'text-red-600' },
    { label: 'Expired batches', v: s.expired, icon: CalendarClock, tone: 'text-red-600' },
    { label: 'Expiring in 30 days', v: s.e30, icon: CalendarClock, tone: 'text-amber-600' },
    { label: 'Expiring in 60 days', v: s.e60, icon: CalendarClock, tone: 'text-amber-600' },
    { label: 'Expiring in 90 days', v: s.e90, icon: CalendarClock, tone: 'text-amber-600' },
  ]
  const bars = [['Available', s.available - s.low, 'bg-emerald-500'], ['Low stock', s.low, 'bg-amber-500'], ['Out of stock', s.out, 'bg-red-400'], ['Expired', s.expired, 'bg-red-700']] as const
  const max = Math.max(1, ...bars.map((b) => b[1]))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-forest-800">Dashboard</h1>
        <div className="flex flex-wrap gap-2"><Link to="/admin/excel-import" className="btn-ghost">Import Excel</Link><Link to="/admin/stock-reports" className="btn-ghost">Reports</Link><Link to="/admin/inventory/add" className="btn"><Plus size={16} /> Add medicine</Link></div>
      </div>
      <p className="text-sm text-stone-500">Public catalog last synchronised: {synced ? new Date(synced).toLocaleString('en-IN') : 'not yet'}</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map(({ label, v, icon: I, tone }) => (
          <div key={label} className="panel flex items-center gap-4">
            <I className={tone} size={26} />
            <div><div className="text-2xl font-bold">{v.toLocaleString('en-IN')}</div><div className="text-sm text-stone-500">{label}</div></div>
          </div>
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="panel">
          <h2 className="mb-4 font-semibold">Inventory overview</h2>
          {s.total === 0 ? <p className="text-sm text-stone-500">No medicines yet. Add your first batch to see the chart.</p> :
            bars.map(([l, v, c]) => (
              <div key={l} className="mb-3">
                <div className="mb-1 flex justify-between text-sm"><span>{l}</span><span className="font-semibold">{Math.max(0, v)}</span></div>
                <div className="h-2.5 rounded bg-stone-100"><div className={`h-2.5 rounded ${c}`} style={{ width: `${(Math.max(0, v) / max) * 100}%` }} /></div>
              </div>))}
        </div>
        <div className="panel">
          <h2 className="mb-4 font-semibold">Recent stock updates</h2>
          {recent.length === 0 ? <p className="text-sm text-stone-500">Nothing yet.</p> :
            <ul className="divide-y divide-stone-100">{recent.map((b) => (
              <li key={b.$id} className="flex items-center justify-between py-2 text-sm">
                <Link className="font-semibold hover:underline" to={`/admin/inventory/${b.$id}`}>{b.medicineName}</Link>
                <span className="text-stone-500">Batch {b.batchNo} · {b.quantity} units · {new Date(b.$updatedAt).toLocaleDateString('en-IN')}</span>
              </li>))}</ul>}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        {([['Low stock', lowList, (b: Batch) => `${b.quantity} left`], ['Expiring within 30 days', soon, (b: Batch) => new Date(b.expiry).toLocaleDateString('en-IN')], ['Recently added', added, (b: Batch) => new Date(b.$createdAt).toLocaleDateString('en-IN')]] as const).map(([title, list, info]) => (
          <div key={title} className="panel"><h2 className="mb-3 font-semibold">{title}</h2>
            {list.length === 0 ? <p className="text-sm text-stone-500">Nothing to show.</p> : <ul className="divide-y divide-stone-100 text-sm">{list.map((b) => <li key={b.$id} className="flex justify-between gap-2 py-2"><Link className="font-semibold hover:underline" to={`/admin/inventory/${b.$id}`}>{b.medicineName}</Link><span className="text-stone-500">{info(b)}</span></li>)}</ul>}</div>))}
      </div>
    </div>
  )
}
