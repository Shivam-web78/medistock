import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { COL, DB, ID, databases, type Batch } from '../lib/appwrite'
import { useAuth } from '../auth/AuthContext'
import { writeAudit, writeMovement } from '../lib/audit'
import { batchSchema, type BatchForm as FormValues } from '../lib/schemas'
import { makeMedKey, makeUniqueKey } from '../lib/stock'
import { syncMedicines } from '../lib/catalog'
import { useSettings } from '../lib/settings'

const iso = (d: string) => new Date(`${d}T00:00:00.000Z`).toISOString()
const day = (s?: string) => (s ? s.slice(0, 10) : '')
const clean = (v?: string) => (v && v.trim() ? v.trim() : undefined)

export default function BatchForm() {
  const { id } = useParams(); const nav = useNavigate(); const { user } = useAuth(); const { settings } = useSettings()
  const [orig, setOrig] = useState<Batch | null>(null); const [loading, setLoading] = useState(!!id); const [busy, setBusy] = useState(false)
  const { register, handleSubmit, reset, watch, formState: { errors } } = useForm<FormValues>({ resolver: zodResolver(batchSchema) })

  useEffect(() => {
    if (!id) return
    databases.getDocument(DB, COL.batches, id).then((d) => {
      const b = d as unknown as Batch; setOrig(b)
      reset({ ...b, expiry: day(b.expiry), mfgDate: day(b.mfgDate), purchasePrice: b.purchasePrice ?? ('' as unknown as undefined) } as FormValues)
    }).catch(() => toast.error('Batch not found')).finally(() => setLoading(false))
  }, [id, reset])

  const qtyChanged = orig && Number(watch('quantity')) !== orig.quantity

  async function onSubmit(v: FormValues) {
    if (!user) return
    if (orig && qtyChanged && !clean(v.reason)) return toast.error('Enter a reason for changing the quantity.')
    setBusy(true)
    const data = {
      medicineName: v.medicineName, genericName: clean(v.genericName), brandName: clean(v.brandName), category: clean(v.category), manufacturer: clean(v.manufacturer),
      batchNo: v.batchNo, sku: clean(v.sku), quantity: v.quantity, purchasePrice: v.purchasePrice, ptr: v.ptr, ptc: v.ptc, mrp: v.mrp,
      expiry: iso(v.expiry), mfgDate: v.mfgDate ? iso(v.mfgDate) : null, supplier: clean(v.supplier),
      uniqueKey: makeUniqueKey(v.sku, v.medicineName, v.batchNo), medKey: makeMedKey(v.sku, v.medicineName),
    }
    try {
      let doc: Batch
      if (orig) {
        doc = (await databases.updateDocument(DB, COL.batches, orig.$id, data)) as unknown as Batch
        await writeAudit({ userId: user.$id, action: 'batch_update', recordId: orig.$id, before: orig, after: data, reason: clean(v.reason) })
        if (qtyChanged) await writeMovement({ batchId: orig.$id, medicineName: v.medicineName, delta: v.quantity - orig.quantity, newQuantity: v.quantity, reason: v.reason!.trim(), userId: user.$id })
      } else {
        doc = (await databases.createDocument(DB, COL.batches, ID.unique(), data)) as unknown as Batch
        await writeAudit({ userId: user.$id, action: 'batch_create', recordId: doc.$id, after: data })
        await writeMovement({ batchId: doc.$id, medicineName: v.medicineName, delta: v.quantity, newQuantity: v.quantity, reason: 'Opening stock', userId: user.$id })
      }
      try { await syncMedicines([data.medKey, orig?.medKey], settings) } catch { toast.warning('Saved, but the public list could not be refreshed. Use Rebuild public catalog in Shop settings.') }
      toast.success(orig ? 'Batch updated' : 'Medicine added'); nav('/admin/inventory')
    } catch (e: unknown) {
      const code = (e as { code?: number }).code
      toast.error(code === 409 ? 'This batch already exists for this medicine. Edit the existing batch instead.' : 'Could not save. Please try again.')
    } finally { setBusy(false) }
  }

  if (loading) return <div className="panel h-64 animate-pulse" />
  const F = ({ name, label, type = 'text', ph }: { name: keyof FormValues; label: string; type?: string; ph?: string }) => (
    <div><label className="label" htmlFor={name}>{label}</label>
      <input id={name} className="input" type={type} step={type === 'number' ? 'any' : undefined} placeholder={ph} {...register(name)} />
      {errors[name] && <p className="err">{errors[name]?.message as string}</p>}</div>)

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-3xl space-y-5">
      <h1 className="font-display text-2xl font-bold text-forest-800">{orig ? 'Edit batch' : 'Add medicine'}</h1>
      <div className="panel grid gap-4 md:grid-cols-2">
        <F name="medicineName" label="Medicine name" /><F name="genericName" label="Generic / salt name" />
        <F name="brandName" label="Brand name" /><F name="category" label="Category" ph="Tablet, Syrup, Injection…" />
        <F name="manufacturer" label="Manufacturer" /><F name="sku" label="Medicine code (SKU)" />
      </div>
      <div className="panel grid gap-4 md:grid-cols-2">
        <F name="batchNo" label="Batch number" /><F name="quantity" label="Quantity (units)" type="number" />
        <F name="purchasePrice" label="Purchase price (₹, private)" type="number" /><F name="mrp" label="MRP (₹)" type="number" />
        <F name="ptr" label="PTR (₹, public)" type="number" /><F name="ptc" label="PTC (₹, public)" type="number" />
        <F name="mfgDate" label="Manufacturing date (optional)" type="date" /><F name="expiry" label="Expiry date" type="date" />
        <F name="supplier" label="Supplier (optional, private)" />
        {orig && qtyChanged && <F name="reason" label="Reason for quantity change" ph="For example: stock count correction" />}
      </div>
      <div className="flex justify-end gap-2"><button type="button" className="btn-ghost" onClick={() => nav(-1)}>Cancel</button>
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : orig ? 'Save changes' : 'Add medicine'}</button></div>
    </form>
  )
}
