import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { BellRing, FileBarChart, FileSpreadsheet, LayoutDashboard, LogOut, Menu, Package, QrCode, Settings as Cog, UserCircle, X } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { SettingsProvider } from '../lib/settings'

const links = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/admin/inventory', label: 'Inventory', icon: Package },
  { to: '/admin/excel-import', label: 'Excel import', icon: FileSpreadsheet },
  { to: '/admin/expiry-alerts', label: 'Expiry alerts', icon: BellRing },
  { to: '/admin/stock-reports', label: 'Stock reports', icon: FileBarChart },
  { to: '/admin/qr-code', label: 'QR code', icon: QrCode },
  { to: '/admin/shop-settings', label: 'Shop settings', icon: Cog },
  { to: '/admin/profile', label: 'Profile', icon: UserCircle },
]

export default function AdminLayout() {
  const { user, logout } = useAuth()
  const nav = useNavigate()
  const [open, setOpen] = useState(false)

  const side = (
    <nav className="flex h-full flex-col bg-forest-900 p-4 text-forest-100">
      <div className="mb-8 px-2 font-display text-2xl font-bold text-white">MediStock</div>
      <div className="flex-1 space-y-1 overflow-y-auto">
        {links.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} onClick={() => setOpen(false)}
            className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold ${isActive ? 'bg-forest-700 text-white' : 'hover:bg-forest-800'}`}>
            <Icon size={18} /> {label}
          </NavLink>
        ))}
      </div>
      <button className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold hover:bg-forest-800"
        onClick={async () => { await logout(); nav('/admin/login') }}>
        <LogOut size={18} /> Sign out
      </button>
    </nav>
  )

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="hidden lg:block">{side}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <div className="relative h-full w-64">{side}</div>
        </div>
      )}
      <div className="min-w-0">
        <header className="flex items-center justify-between border-b border-stone-200 bg-white px-4 py-3">
          <button className="lg:hidden" aria-label="Open menu" onClick={() => setOpen((o) => !o)}>{open ? <X /> : <Menu />}</button>
          <div className="text-sm text-stone-500">Signed in as <span className="font-semibold text-stone-800">{user?.email}</span></div>
        </header>
        <main className="p-4 md:p-6"><SettingsProvider><Outlet /></SettingsProvider></main>
      </div>
    </div>
  )
}
