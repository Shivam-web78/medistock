import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '../auth/AuthContext'

export default function Login() {
  const { user, login } = useAuth()
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  if (user) return <Navigate to="/admin/dashboard" replace />

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true)
    try { await login(email.trim(), password); nav('/admin/dashboard') }
    catch (err) { toast.error(err instanceof Error && err.message.includes('administrator') ? err.message : 'Wrong email or password.') }
    finally { setBusy(false) }
  }
  return (
    <div className="grid min-h-screen place-items-center bg-forest-900 p-4">
      <form onSubmit={submit} className="w-full max-w-sm rounded-2xl bg-white p-7 shadow-xl">
        <h1 className="font-display text-3xl font-bold text-forest-800">MediStock</h1>
        <p className="mb-6 mt-1 text-sm text-stone-500">Administrator sign in</p>
        <label className="label" htmlFor="e">Email</label>
        <input id="e" className="input mb-4" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className="label" htmlFor="p">Password</label>
        <input id="p" className="input mb-6" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <button className="btn w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  )
}
