import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { account } from '../lib/appwrite'
import { useAuth } from '../auth/AuthContext'

export default function Profile() {
  const { user } = useAuth()
  const [name, setName] = useState(user?.name || ''); const [oldP, setOld] = useState(''); const [newP, setNew] = useState(''); const [busy, setBusy] = useState(false)
  async function saveName(e: FormEvent) { e.preventDefault(); try { await account.updateName(name.trim()); toast.success('Name updated') } catch { toast.error('Could not update the name.') } }
  async function savePw(e: FormEvent) {
    e.preventDefault(); if (newP.length < 8) return toast.error('New password needs at least 8 characters.')
    setBusy(true); try { await account.updatePassword(newP, oldP); toast.success('Password changed'); setOld(''); setNew('') } catch { toast.error('Current password is wrong, or the new one is too weak.') } finally { setBusy(false) }
  }
  return (
    <div className="mx-auto max-w-md space-y-5">
      <h1 className="font-display text-2xl font-bold text-forest-800">Profile</h1>
      <form onSubmit={saveName} className="panel space-y-3"><div className="text-sm text-stone-500">{user?.email}</div><label className="label" htmlFor="n">Name</label><input id="n" className="input" value={name} onChange={(e) => setName(e.target.value)} /><button className="btn">Save name</button></form>
      <form onSubmit={savePw} className="panel space-y-3"><h2 className="font-semibold">Change password</h2><label className="label" htmlFor="o">Current password</label><input id="o" type="password" autoComplete="current-password" className="input" value={oldP} onChange={(e) => setOld(e.target.value)} required />
        <label className="label" htmlFor="np">New password</label><input id="np" type="password" autoComplete="new-password" className="input" value={newP} onChange={(e) => setNew(e.target.value)} required /><button className="btn" disabled={busy}>Change password</button></form>
    </div>
  )
}
