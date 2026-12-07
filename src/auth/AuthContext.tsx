import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Models } from 'appwrite'
import { ADMIN_TEAM, account, teams } from '../lib/appwrite'
import { writeAudit } from '../lib/audit'

type Ctx = {
  user: Models.User<Models.Preferences> | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}
const AuthCtx = createContext<Ctx>(null as unknown as Ctx)
export const useAuth = () => useContext(AuthCtx)

async function isAdmin(): Promise<boolean> {
  const res = await teams.list()
  return res.teams.some((t) => t.$id === ADMIN_TEAM)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Ctx['user']>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      try {
        const u = await account.get()
        if (await isAdmin()) setUser(u)
      } catch { /* not signed in */ }
      setLoading(false)
    })()
  }, [])

  const login: Ctx['login'] = async (email, password) => {
    await account.createEmailPasswordSession(email, password)
    const u = await account.get()
    if (!(await isAdmin())) {
      await account.deleteSession('current')
      throw new Error('This account is not an administrator.')
    }
    setUser(u)
    writeAudit({ userId: u.$id, action: 'admin_login' }).catch(() => {})
  }
  const logout = async () => { await account.deleteSession('current'); setUser(null) }

  return <AuthCtx.Provider value={{ user, loading, login, logout }}>{children}</AuthCtx.Provider>
}
