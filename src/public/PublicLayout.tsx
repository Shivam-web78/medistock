import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { LogIn } from 'lucide-react'
import { logoUrl, usePublicShop } from './usePublicShop'

export default function PublicLayout({ children }: { children: ReactNode }) {
  const { shop } = usePublicShop()
  return (
    <div className="flex min-h-screen flex-col bg-stone-50">
      <div className="bg-forest-900 text-emerald-100">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em]">
          <span>Public medicine disclosure</span>
          <span className="hidden text-emerald-200/80 sm:inline">Stock information for visitors</span>
        </div>
      </div>
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <Link to="/" className="flex min-w-0 items-center gap-3">
            {shop?.logoFileId ? <img src={logoUrl(shop.logoFileId)} alt="" className="h-11 w-11 shrink-0 rounded-lg border border-stone-200 bg-white object-contain p-1" /> : <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-forest-700 font-display text-xl font-bold text-white">M</span>}
            <span className="min-w-0">
              <span className="block truncate font-display text-lg font-bold leading-tight text-stone-900 sm:text-xl">{shop?.shopName || 'Medicine availability'}</span>
              <span className="mt-1 block text-xs font-semibold text-stone-500">Official shop information &amp; live catalog</span>
            </span>
          </Link>
          <nav aria-label="Public navigation" className="flex max-w-full flex-wrap items-center justify-end gap-1 text-sm font-semibold">
            <NavLink to="/medicines" className={({ isActive }) => `rounded-md px-3 py-2 ${isActive ? 'bg-forest-50 text-forest-800' : 'text-stone-600 hover:bg-stone-100'}`}>Medicines</NavLink>
            <NavLink to="/shop-information" className={({ isActive }) => `rounded-md px-3 py-2 ${isActive ? 'bg-forest-50 text-forest-800' : 'text-stone-600 hover:bg-stone-100'}`}>Shop information</NavLink>
            <Link to="/admin/login" className="ml-1 inline-flex min-h-11 items-center gap-2 rounded-md bg-forest-700 px-4 py-2 font-bold text-white hover:bg-forest-800"><LogIn size={16} />Staff sign in</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">{children}</main>
      <footer className="mt-8 border-t border-stone-200 bg-white px-4 py-6 text-xs leading-relaxed text-stone-500">
        <p className="mx-auto max-w-6xl">Availability is indicative and may change before your visit. Listing a medicine does not authorise its sale. Prescription medicines are supplied only against a valid prescription and under the supervision of a registered pharmacist.</p>
        <p className="mx-auto mt-3 max-w-6xl"><Link className="font-semibold text-stone-600 underline underline-offset-2" to="/privacy-policy">Privacy policy</Link><span className="px-2 text-stone-300">/</span><Link className="font-semibold text-stone-600 underline underline-offset-2" to="/terms">Terms</Link></p>
      </footer>
    </div>
  )
}
