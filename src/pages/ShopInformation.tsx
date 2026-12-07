import PublicLayout from '../public/PublicLayout'
import { logoUrl, usePublicShop } from '../public/usePublicShop'

export default function ShopInformation() {
  const { shop, done } = usePublicShop()
  const address = shop ? [shop.address, shop.district, shop.state, shop.pin && `India-${shop.pin}`].filter(Boolean).join(', ') : ''
  const rows: [string, string | undefined][] = shop ? [
    ['Pharmacy name', shop.shopName], ['Attached hospital', shop.attachedHospital], ['Licensee / proprietor', shop.licenseeProprietor], ['Premises address', address],
    ['Contact number', shop.phone], ['Opening / closing time', shop.hours], ['Drug license no(s).', shop.drugLicenceNo], ['D.L. valid upto', shop.licenceValidity],
    ['GSTIN number', shop.gstin], ['Food license (FSSAI)', shop.foodLicenseFssai], ['Registered pharmacist', shop.pharmacistName],
    ['Pharmacist role', shop.pharmacistDesignation], ['Pharmacist registration no.', shop.pharmacistRegNo], ['Dispensing supervision', shop.dispensingSupervision],
    ['Stock update policy', shop.stockUpdatePolicy], ['Regulatory authority', shop.regulatoryAuthority],
  ] : []
  return (
    <PublicLayout>
      <h1 className="mb-4 font-display text-2xl font-bold text-forest-800">Shop information</h1>
      {!done ? <div className="h-40 animate-pulse rounded-xl bg-stone-200" /> : !shop ? <p className="panel">Shop details have not been published yet.</p> : (
        <div className="panel">
          {shop.logoFileId && <img src={logoUrl(shop.logoFileId)} alt={`${shop.shopName} logo`} className="mb-4 h-20 object-contain" />}
          <h2 className="mb-3 text-xl font-semibold">{shop.shopName}</h2>
          <dl className="divide-y divide-stone-100">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className="grid gap-1 py-2 sm:grid-cols-[200px_1fr]"><dt className="font-semibold text-stone-600">{k}</dt><dd className="whitespace-pre-line break-words">{v}</dd></div>)}</dl>
          {shop.publicNotice && <p className="mt-4 rounded-lg border border-red-200 border-l-4 border-l-red-600 bg-red-50 p-3 text-sm font-semibold leading-relaxed text-red-900">{shop.publicNotice}</p>}
        </div>)}
    </PublicLayout>
  )
}
