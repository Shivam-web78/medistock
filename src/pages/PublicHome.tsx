import { useEffect, useState } from 'react'
import { useLocation, useSearchParams } from 'react-router-dom'
import { ArrowDown, Search, ShieldCheck } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { COL, DB, Query, databases } from '../lib/appwrite'
import { startOfToday } from '../lib/stock'
import PublicLayout from '../public/PublicLayout'
import { logoUrl, usePublicShop } from '../public/usePublicShop'

type Item = { $id: string; medicineName: string; genericName?: string; brandName?: string; manufacturer?: string; batchNo: string; category?: string; availability: string; expiry: string; ptr?: number; ptc?: number; $updatedAt: string }
const PAGE = 20
// Safety net: expired batches never appear available, even between scheduled catalog refreshes.
const effective = (d: Item) => (d.availability !== 'unavailable' && new Date(d.expiry) < startOfToday() ? 'unavailable' : d.availability)
const LABEL: Record<string, [string, string]> = { available: ['Available', 'bg-emerald-100 text-emerald-800'], limited: ['Limited stock', 'bg-amber-100 text-amber-800'], unavailable: ['Not available', 'bg-stone-200 text-stone-700'] }

export default function PublicHome() {
  const { shop } = usePublicShop()
  const home = useLocation().pathname === '/'
  const [sp, setSp] = useSearchParams()
  const [text, setText] = useState(sp.get('q') || '')
  const term = (sp.get('q') || '').trim(); const cat = sp.get('cat') || ''
  const [items, setItems] = useState<Item[]>([]); const [total, setTotal] = useState(0); const [page, setPage] = useState(0)
  const [loading, setLoading] = useState(true); const [error, setError] = useState('')

  useEffect(() => { const t = setTimeout(() => { const n = new URLSearchParams(sp); text.trim() ? n.set('q', text.trim()) : n.delete('q'); setSp(n, { replace: true }) }, 350); return () => clearTimeout(t) }, [text]) // eslint-disable-line
  useEffect(() => { setPage(0) }, [term, cat])
  useEffect(() => {
    let live = true; setLoading(true); setError('')
    const f: string[] = []
    if (term) f.push(Query.or([Query.search('medicineName', term), Query.search('genericName', term), Query.search('brandName', term), Query.search('manufacturer', term), Query.search('batchNo', term)]))
    if (cat) f.push(Query.equal('category', cat))
    databases.listDocuments(DB, COL.publicBatches, [...f, Query.orderAsc('medicineName'), Query.limit(PAGE), Query.offset(page * PAGE)])
      .then((r) => { if (live) { setItems(r.documents as unknown as Item[]); setTotal(r.total) } })
      .catch(() => live && setError('Search is not available right now. Please try again shortly.'))
      .finally(() => live && setLoading(false))
    return () => { live = false }
  }, [term, cat, page])

  const setCat = (c: string) => { const n = new URLSearchParams(sp); c ? n.set('cat', c) : n.delete('cat'); setSp(n) }
  const pages = Math.max(1, Math.ceil(total / PAGE))
  const updated = shop?.catalogUpdatedAt ? new Date(shop.catalogUpdatedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : null
  const publicUrl = (import.meta.env.VITE_PUBLIC_URL as string) || window.location.origin
  const qrUrl = `${publicUrl.replace(/\/$/, '')}/medicines`
  const location = [shop?.address, shop?.district, shop?.state, shop?.pin && `India-${shop.pin}`].filter(Boolean).join(', ')
  const emptyCatalogMessage = term || cat ? 'No batches match these filters.' : 'No batch disclosures have been published yet. Please check back soon.'
  const licenseRows: [string, string | undefined][] = [
    ['Pharmacy Name', shop?.shopName], ['Attached Hospital', shop?.attachedHospital], ['Licensee / Proprietor', shop?.licenseeProprietor],
    ['Drug License No(s).', shop?.drugLicenceNo], ['D.L. Valid Upto', shop?.licenceValidity], ['GSTIN Number', shop?.gstin],
    ['Food License (FSSAI)', shop?.foodLicenseFssai], ['Opening / Closing Time', shop?.hours], ['Contact Number', shop?.phone], ['Premises Address', location || undefined],
  ]
  const pharmacistRows: [string, string | undefined][] = [
    ['Dispensing Supervision', shop?.dispensingSupervision], ['Stock Update Policy', shop?.stockUpdatePolicy], ['Regulatory Authority', shop?.regulatoryAuthority],
  ]

  return (
    <PublicLayout>
      {home && <>
        <section className="relative overflow-hidden rounded-xl border border-forest-900 bg-forest-900 text-white">
          <div className="absolute inset-y-0 right-0 hidden w-2/5 bg-emerald-800/30 sm:block" aria-hidden="true" />
          <div className="relative grid gap-8 p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-8">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-300/30 bg-emerald-100/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.1em] text-emerald-100"><ShieldCheck size={14} /> Public stock disclosure</div>
              <div className="flex items-center gap-4">
                {shop?.logoFileId && <img src={logoUrl(shop.logoFileId)} alt="" className="h-14 w-14 rounded-lg border border-white/20 bg-white object-contain p-1 sm:h-16 sm:w-16" />}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-emerald-200">{shop?.shopName || 'Community pharmacy'}</p>
                  <h1 className="mt-1 font-display text-3xl font-bold leading-tight sm:text-4xl">Medicine stock &amp; price disclosure</h1>
                </div>
              </div>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-emerald-50/85 sm:text-base">Search published batch details, stock status, and PTR/PTC prices before visiting.</p>
              <a href="#catalog" className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-md bg-emerald-300 px-4 py-2 text-sm font-bold text-forest-900 hover:bg-emerald-200">Browse medicine list <ArrowDown size={16} /></a>
            </div>
            <div className="flex flex-col items-center gap-3 border-t border-white/15 pt-5 text-center sm:border-0 sm:pt-0">
              <div className="rounded-md bg-white p-2"><QRCodeSVG value={qrUrl} size={112} level="M" marginSize={1} className="h-24 w-24 sm:h-28 sm:w-28" /></div>
              <div className="text-center">
                <p className="text-sm font-bold">Scan to view catalog</p>
                <p className="mt-1 text-xs text-emerald-100/75">{updated ? `Updated ${updated}` : 'Current published listings'}</p>
              </div>
            </div>
          </div>
        </section>

        <section aria-label="License and pharmacist details" className="mt-4 grid gap-4 lg:grid-cols-2">
          <article className="rounded-lg border border-stone-200 bg-white p-4 sm:p-5">
            <h2 className="border-b border-stone-200 pb-3 font-display text-lg font-bold text-stone-900">1. License &amp; Establishment Details</h2>
            <dl className="divide-y divide-stone-100">
              {licenseRows.filter(([, value]) => value).map(([label, value]) => <div key={label} className="grid gap-1 py-2.5 sm:grid-cols-[minmax(145px,0.8fr)_1.2fr] sm:gap-3">
                <dt className="text-sm font-semibold text-stone-500">{label}</dt><dd className="whitespace-pre-line break-words text-sm font-semibold text-stone-800">{value}</dd>
              </div>)}
            </dl>
          </article>
          <article className="rounded-lg border border-stone-200 bg-white p-4 sm:p-5">
            <h2 className="border-b border-stone-200 pb-3 font-display text-lg font-bold text-stone-900">2. Registered Pharmacist Details</h2>
            <div className="mt-4 rounded-lg border border-stone-200 bg-stone-50 p-3">
              <p className="font-display text-lg font-bold text-stone-900">{shop?.pharmacistName || 'Pharmacist details not published'}</p>
              {shop?.pharmacistDesignation && <p className="mt-1 text-sm text-stone-600">{shop.pharmacistDesignation}</p>}
              {shop?.pharmacistRegNo && <p className="mt-2 inline-flex rounded-sm bg-sky-100 px-2 py-1 text-sm font-bold text-sky-800">Reg No: {shop.pharmacistRegNo}</p>}
            </div>
            <dl className="mt-3 divide-y divide-stone-100">
              {pharmacistRows.filter(([, value]) => value).map(([label, value]) => <div key={label} className="grid gap-1 py-2.5 sm:grid-cols-[minmax(145px,0.8fr)_1.2fr] sm:gap-3">
                <dt className="text-sm font-semibold text-stone-500">{label}</dt><dd className="break-words text-sm text-stone-800">{value}</dd>
              </div>)}
            </dl>
            {shop?.publicNotice && <p className="mt-4 rounded-lg border border-red-200 border-l-4 border-l-red-600 bg-red-50 p-3 text-sm font-semibold leading-relaxed text-red-900">{shop.publicNotice}</p>}
          </article>
        </section>
      </>}

      <section id="catalog" className="mt-8 scroll-mt-6">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-stone-200 pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-forest-700">Public catalog</p>
            <h2 className="mt-1 font-display text-2xl font-bold text-stone-900">Medicine stock &amp; price list</h2>
          </div>
          <p className="text-sm font-semibold text-forest-700">{loading ? 'Loading catalog…' : `${total.toLocaleString('en-IN')} ${total === 1 ? 'batch' : 'batches'}`}</p>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search size={18} className="absolute left-3 top-3.5 text-stone-400" />
            <input className="input min-h-12 border-stone-300 pl-10 text-base" placeholder="Search medicine, brand, manufacturer, generic name or batch" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search medicines" />
          </div>
          {text && <button className="btn-ghost min-h-12" onClick={() => { setText(''); const n = new URLSearchParams(sp); n.delete('q'); setSp(n) }}>Clear search</button>}
        </div>
        {!!shop?.categories?.length && <div className="mt-3 flex flex-wrap gap-2" aria-label="Filter by category">
          {['', ...shop.categories].map((c) => <button key={c || 'all'} onClick={() => setCat(c)} aria-pressed={cat === c} className={`min-h-9 rounded-md border px-3 py-1.5 text-sm font-semibold transition-colors ${cat === c ? 'border-forest-700 bg-forest-700 text-white' : 'border-stone-300 bg-white text-stone-700 hover:border-forest-600 hover:text-forest-800'}`}>{c || 'All categories'}</button>)}
        </div>}

        <div className="mt-4 overflow-hidden rounded-lg border border-stone-200 bg-white">
          {error ? <p role="alert" className="p-6 text-sm text-red-700">{error}</p> : loading ? <div className="space-y-3 p-5" aria-label="Loading medicines">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-10 animate-pulse rounded bg-stone-100" />)}</div>
            : <>
              <div className="divide-y divide-stone-200 xl:hidden">
                {items.length === 0 ? <p className="p-8 text-center text-sm text-stone-600">{emptyCatalogMessage}</p> : items.map((d, i) => { const [label, tone] = LABEL[effective(d)] || LABEL.unavailable; return <article key={d.$id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-stone-500">Batch {page * PAGE + i + 1}</p>
                      <h3 className="mt-1 break-words text-base font-bold leading-snug text-stone-900">{d.brandName || d.medicineName}</h3>
                      {d.brandName && d.medicineName !== d.brandName && <p className="mt-1 break-words text-xs text-stone-500">{d.medicineName}</p>}
                    </div>
                    <span className={`shrink-0 rounded-sm px-2 py-1 text-xs font-bold ${tone}`}>{label === 'Available' ? 'In Stock' : label}</span>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-3 text-sm">
                    <div className="min-w-0"><dt className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">Manufacturer</dt><dd className="mt-1 break-words font-medium text-stone-800">{d.manufacturer || '—'}</dd></div>
                    <div className="min-w-0"><dt className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">Generic drug</dt><dd className="mt-1 break-words font-medium text-stone-800">{d.genericName || '—'}</dd></div>
                    <div className="min-w-0"><dt className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">Batch No.</dt><dd className="mt-1 break-all font-medium text-stone-800">{d.batchNo}</dd></div>
                    <div className="min-w-0"><dt className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">Expiry</dt><dd className="mt-1 font-medium text-stone-800">{new Date(d.expiry).toLocaleDateString('en-IN')}</dd></div>
                    <div className="min-w-0"><dt className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">PTR</dt><dd className="mt-1 font-semibold text-stone-900">{d.ptr != null ? `₹${d.ptr.toFixed(2)}` : '—'}</dd></div>
                    <div className="min-w-0"><dt className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">PTC</dt><dd className="mt-1 font-semibold text-stone-900">{d.ptc != null ? `₹${d.ptc.toFixed(2)}` : '—'}</dd></div>
                  </dl>
                </article> })}
              </div>
              <div className="hidden overflow-x-auto xl:block">
                <table className="w-full min-w-[1180px] border-collapse text-left text-sm">
                  <thead className="bg-forest-900 text-xs uppercase tracking-wide text-white">
                    <tr><th scope="col" className="px-4 py-3">S.No</th><th scope="col" className="px-4 py-3">Manufacturer Name</th><th scope="col" className="px-4 py-3">Brand Name</th><th scope="col" className="px-4 py-3">Generic Drug Name</th><th scope="col" className="px-4 py-3">Batch No.</th><th scope="col" className="px-4 py-3">Expiry</th><th scope="col" className="px-4 py-3">Stock Status</th><th scope="col" className="px-4 py-3">PTR (Price to Retail)</th><th scope="col" className="px-4 py-3">PTC (Price to Consumer)</th></tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {items.length === 0 ? <tr><td colSpan={9} className="p-8 text-center text-sm text-stone-600">{emptyCatalogMessage}</td></tr> : items.map((d, i) => { const [label, tone] = LABEL[effective(d)] || LABEL.unavailable; return <tr key={d.$id} className="odd:bg-white even:bg-stone-50/80 hover:bg-emerald-50/50">
                      <td className="px-4 py-3 text-stone-500">{page * PAGE + i + 1}</td>
                      <td className="max-w-[200px] px-4 py-3 font-semibold text-stone-700">{d.manufacturer || '—'}</td>
                      <td className="max-w-[220px] px-4 py-3 font-bold text-stone-800">{d.brandName || d.medicineName}</td>
                      <td className="max-w-[220px] px-4 py-3 text-stone-600">{d.genericName || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-stone-700">{d.batchNo}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-stone-700">{new Date(d.expiry).toLocaleDateString('en-IN')}</td>
                      <td className="px-4 py-3"><span className={`inline-flex whitespace-nowrap rounded-sm px-2 py-1 text-xs font-bold ${tone}`}>{label === 'Available' ? 'In Stock' : label}</span></td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-stone-800">{d.ptr != null ? `₹${d.ptr.toFixed(2)}` : '—'}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-semibold text-stone-800">{d.ptc != null ? `₹${d.ptc.toFixed(2)}` : '—'}</td>
                    </tr> })}
                  </tbody>
                </table>
              </div>
            </>}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-stone-500">Availability and prices are shown per batch and may change. Exact quantities, supplier details, purchase costs and MRP are not included in this public listing. Please confirm availability with the shop before travelling.</p>
        {total > PAGE && <div className="mt-4 flex items-center justify-between text-sm"><button className="btn-ghost" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button><span className="text-stone-600">Page {page + 1} of {pages}</span><button className="btn-ghost" disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button></div>}
        {updated && <p className="mt-3 text-xs text-stone-500">Catalog last updated: {updated}</p>}
      </section>
    </PublicLayout>
  )
}
