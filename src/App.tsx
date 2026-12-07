import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import RequireAdmin from './auth/RequireAdmin'
import AdminLayout from './components/AdminLayout'

const PublicHome = lazy(() => import('./pages/PublicHome'))
const Login = lazy(() => import('./pages/Login'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Inventory = lazy(() => import('./pages/Inventory'))
const BatchForm = lazy(() => import('./pages/BatchForm'))
const ExcelImport = lazy(() => import('./pages/ExcelImport'))
const Alerts = lazy(() => import('./pages/Alerts'))
const Reports = lazy(() => import('./pages/Reports'))
const ShopSettings = lazy(() => import('./pages/ShopSettings'))
const QrPoster = lazy(() => import('./pages/QrPoster'))
const Profile = lazy(() => import('./pages/Profile'))
const ShopInformation = lazy(() => import('./pages/ShopInformation'))
const Privacy = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Privacy })))
const Terms = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Terms })))

export default function App() {
  return (
    <Suspense fallback={<div className="p-10 text-stone-500">Loading…</div>}>
      <Routes>
        <Route path="/" element={<PublicHome />} />
        <Route path="/medicines" element={<PublicHome />} />
        <Route path="/shop-information" element={<ShopInformation />} />
        <Route path="/privacy-policy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/admin/login" element={<Login />} />
        <Route path="/admin" element={<RequireAdmin><AdminLayout /></RequireAdmin>}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="inventory" element={<Inventory />} />
          <Route path="inventory/add" element={<BatchForm />} />
          <Route path="inventory/:id" element={<BatchForm />} />
          <Route path="excel-import" element={<ExcelImport />} />
          <Route path="expiry-alerts" element={<Alerts />} />
          <Route path="stock-reports" element={<Reports />} />
          <Route path="shop-settings" element={<ShopSettings />} />
          <Route path="qr-code" element={<QrPoster />} />
          <Route path="profile" element={<Profile />} />
        </Route>
        <Route path="*" element={<div className="p-10">Page not found. <a className="underline" href="/">Go home</a></div>} />
      </Routes>
    </Suspense>
  )
}
