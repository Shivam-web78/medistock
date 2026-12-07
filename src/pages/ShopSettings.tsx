import { useEffect, useState, type ChangeEvent } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { BUCKET, COL, DB, ID, databases, storage } from '../lib/appwrite'
import { useAuth } from '../auth/AuthContext'
import { writeAudit } from '../lib/audit'
import { rebuildPublicCatalog } from '../lib/catalog'
import { useSettings, type Settings } from '../lib/settings'
import { logoUrl } from '../public/usePublicShop'

const t = (n: number) => z.string().trim().max(n).optional().or(z.literal(''))
const schema = z.object({
  shopName: z.string().trim().min(2, 'Enter the shop name').max(255), address: t(1000), state: t(100), district: t(100), pin: z.string().trim().regex(/^(\d{6})?$/, 'PIN code has 6 digits').optional(),
  phone: t(20), drugLicenceNo: t(255), licenceValidity: t(100), pharmacistName: t(255), pharmacistRegNo: t(100), hours: t(255),
  attachedHospital: t(255), licenseeProprietor: t(255), gstin: t(30), foodLicenseFssai: t(30),
  pharmacistDesignation: t(255), dispensingSupervision: t(500), stockUpdatePolicy: t(255), regulatoryAuthority: t(255), publicNotice: t(500),
  lowStockThreshold: z.coerce.number().int().min(0).max(100000), publishMrp: z.boolean(), showLicence: z.boolean(), showPharmacist: z.boolean(),
})
type V = z.infer<typeof schema>
const FIELDS: [keyof V, string][] = [['shopName', 'Registered shop name'], ['address', 'Complete address'], ['state', 'State'], ['district', 'District'], ['pin', 'PIN code'], ['phone', 'Contact number'], ['hours', 'Operating hours'],
  ['drugLicenceNo', 'Drug licence number(s)'], ['licenceValidity', 'Licence validity'], ['pharmacistName', 'Pharmacist name'], ['pharmacistRegNo', 'Pharmacist registration number']]
const DISCLOSURE_FIELDS: [keyof V, string][] = [
  ['attachedHospital', 'Attached hospital'], ['licenseeProprietor', 'Licensee / proprietor'], ['gstin', 'GSTIN number'], ['foodLicenseFssai', 'Food licence (FSSAI)'],
  ['pharmacistDesignation', 'Pharmacist role'], ['dispensingSupervision', 'Dispensing supervision'], ['stockUpdatePolicy', 'Stock update policy'], ['regulatoryAuthority', 'Regulatory authority'], ['publicNotice', 'Public notice'],
]

function validFile(f: File, exts: string[], max: number) {
  const ext = f.name.split('.').pop()?.toLowerCase() || ''
  if (!exts.includes(ext)) { toast.error(`Allowed file types: ${exts.join(', ')}`); return false }
  if (f.size > max) { toast.error(`File is too large. Maximum ${(max / 1e6).toFixed(0)} MB.`); return false }
  return true
}

export default function ShopSettings() {
  const { user } = useAuth(); const { settings, reload } = useSettings()
  const { register, handleSubmit, reset, formState: { errors } } = useForm<V>({ resolver: zodResolver(schema) })
  const [busy, setBusy] = useState(false); const [files, setFiles] = useState<{ $id: string; name: string }[]>([])
  useEffect(() => { reset(settings as unknown as V) }, [settings, reset])
  const loadFiles = () => storage.listFiles(BUCKET.licence).then((r) => setFiles(r.files)).catch(() => {})
  useEffect(() => { loadFiles() }, [])

  async function save(v: V, logoFileId = settings.logoFileId): Promise<boolean> {
    if (!user) return false
    setBusy(true)
    const data = { ...v, logoFileId: logoFileId || null }
    try {
      try { await databases.updateDocument(DB, COL.shop, 'main', data) } catch (e) { if ((e as { code?: number }).code === 404) await databases.createDocument(DB, COL.shop, 'main', data); else throw e }
    } catch { toast.error('Could not save settings. Please try again.'); setBusy(false); return false }
    await reload()
    const warnings: string[] = []
    try { await writeAudit({ userId: user.$id, action: 'shop_settings_update', recordId: 'main', before: settings, after: data }) }
    catch { warnings.push('the audit entry could not be written') }
    try { await rebuildPublicCatalog({ ...settings, ...(data as unknown as Settings) } as Settings) }
    catch { warnings.push('the public catalog could not be refreshed; use Rebuild public catalog') }
    if (warnings.length) toast.warning(`Settings saved, but ${warnings.join(' and ')}.`)
    else toast.success('Settings saved')
    setBusy(false)
    return true
  }
  async function uploadLogo(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f || !validFile(f, ['png', 'jpg', 'jpeg', 'webp'], 2_000_000)) return
    try {
      const up = await storage.createFile(BUCKET.logo, ID.unique(), f)
      const saved = await save(schema.parse({ ...settings, pin: settings.pin || '' }), up.$id)
      if (!saved) { await storage.deleteFile(BUCKET.logo, up.$id).catch(() => {}); return }
      if (settings.logoFileId && settings.logoFileId !== up.$id) await storage.deleteFile(BUCKET.logo, settings.logoFileId).catch(() => {})
    } catch (e) {
      const code = (e as { code?: number }).code
      toast.error(code === 404 ? 'The logo storage bucket is missing. Run the Appwrite setup script.' : code === 401 || code === 403 ? 'Your account cannot upload to the logo bucket. Check the bucket permissions for the admin team.' : 'Could not upload the logo. Check the image format and try again.')
    }
  }
  async function uploadDoc(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f || !validFile(f, ['pdf', 'png', 'jpg', 'jpeg'], 5_000_000)) return
    try { await storage.createFile(BUCKET.licence, ID.unique(), f); toast.success('Document stored privately'); loadFiles() } catch { toast.error('Upload failed.') }
  }
  async function rebuild() {
    setBusy(true)
    try { const r = await rebuildPublicCatalog(settings); toast.success(`Public catalog rebuilt (${r.medicines} medicines)`) } catch { toast.error('Could not rebuild the public catalog.') } finally { setBusy(false) }
  }

  return (
    <form onSubmit={handleSubmit((v) => save(v))} className="mx-auto max-w-3xl space-y-5">
      <h1 className="font-display text-2xl font-bold text-forest-800">Shop settings</h1>
      <div className="panel grid gap-4 md:grid-cols-2">
        {FIELDS.map(([k, l]) => <div key={k} className={k === 'address' || k === 'drugLicenceNo' ? 'md:col-span-2' : ''}><label className="label" htmlFor={k}>{l}</label>{k === 'drugLicenceNo' ? <textarea id={k} rows={2} className="input" {...register(k as 'shopName')} /> : <input id={k} className="input" {...register(k as 'shopName')} />}{errors[k] && <p className="err">{errors[k]?.message as string}</p>}</div>)}
      </div>
      <div className="panel grid gap-4 md:grid-cols-2">
        <h2 className="font-semibold md:col-span-2">Public disclosure details</h2>
        {DISCLOSURE_FIELDS.map(([k, l]) => <div key={k} className={k === 'publicNotice' || k === 'dispensingSupervision' ? 'md:col-span-2' : ''}><label className="label" htmlFor={k}>{l}</label><textarea id={k} rows={k === 'publicNotice' ? 3 : 2} className="input" {...register(k as 'shopName')} />{errors[k] && <p className="err">{errors[k]?.message as string}</p>}</div>)}
      </div>
      <div className="panel space-y-3">
        <div><label className="label" htmlFor="th">Low-stock level (units)</label><input id="th" type="number" className="input max-w-40" {...register('lowStockThreshold')} /></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" {...register('publishMrp')} /> Show MRP on the public website</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" {...register('showLicence')} /> Show drug licence number and validity publicly</label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" {...register('showPharmacist')} /> Show pharmacist name publicly</label>
        <p className="text-xs text-stone-500">Licence details are public when enabled; pharmacist name and registration number are public when pharmacist display is enabled. Purchase prices and suppliers remain private.</p>
      </div>
      <div className="flex flex-wrap gap-2"><button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button><button type="button" className="btn-ghost" disabled={busy} onClick={rebuild}>Rebuild public catalog</button></div>
      <div className="panel"><h2 className="mb-2 font-semibold">Shop logo (public)</h2>{settings.logoFileId && <img src={logoUrl(settings.logoFileId)} alt={`${settings.shopName} logo`} className="mb-3 h-16 max-w-48 rounded border border-stone-200 bg-white object-contain p-1" />}<input type="file" accept=".png,.jpg,.jpeg,.webp" onChange={uploadLogo} /><p className="mt-1 text-xs text-stone-500">PNG, JPG or WebP, up to 2 MB.</p></div>
      <div className="panel"><h2 className="mb-2 font-semibold">Licence documents (private)</h2><input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={uploadDoc} /><p className="mt-1 text-xs text-stone-500">PDF, PNG or JPG, up to 5 MB. Visible only to administrators.</p>
        <ul className="mt-3 divide-y divide-stone-100 text-sm">{files.map((f) => <li key={f.$id} className="flex items-center justify-between py-2"><span>{f.name}</span><button type="button" className="text-red-600" onClick={async () => { if (confirm(`Delete ${f.name}?`)) { await storage.deleteFile(BUCKET.licence, f.$id); loadFiles() } }}>Delete</button></li>)}</ul></div>
    </form>
  )
}
