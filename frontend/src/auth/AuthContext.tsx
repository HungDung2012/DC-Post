import { createContext, useContext, useMemo, useState, useEffect } from 'react'
import type { ReactNode } from 'react'
import api from '../api/client'

export type CurrentUser = {
  user_id: number
  full_name: string
  email: string
  status: string
  roles: { role_id: number; role_name: string }[]
}

type AuthContextValue = {
  user: CurrentUser | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(() => {
    const raw = localStorage.getItem('shipment_admin_user')
    try { return raw ? JSON.parse(raw) as CurrentUser : null } catch { return null }
  })
  const [loading, setLoading] = useState(!!localStorage.getItem('shipment_admin_token'))
  useEffect(() => {
    if (!localStorage.getItem('shipment_admin_token')) return
    api.get('/auth/me').then(r=>{
      const u = r.data.data as CurrentUser
      if (!u.roles?.some(x=>x.role_name==='Admin')) { localStorage.removeItem('shipment_admin_token'); localStorage.removeItem('shipment_admin_user'); setUser(null); return }
      setUser(u); localStorage.setItem('shipment_admin_user', JSON.stringify(u))
    }).catch(()=>{setUser(null);localStorage.removeItem('shipment_admin_token');localStorage.removeItem('shipment_admin_user')}).finally(()=>setLoading(false))
  },[])

  const login = async (email: string, password: string) => {
    const response = await api.post('/auth/login', { email, password })
    const { token, user: currentUser } = response.data
    if (!currentUser.roles?.some((r: {role_name:string})=>r.role_name==='Admin')) throw new Error('Không có quyền quản trị')
    localStorage.setItem('shipment_admin_token', token)
    localStorage.setItem('shipment_admin_user', JSON.stringify(currentUser))
    setUser(currentUser)
  }

  const logout = () => {
    localStorage.removeItem('shipment_admin_token')
    localStorage.removeItem('shipment_admin_user')
    setUser(null)
    window.location.href = '/login'
  }

  const value = useMemo(() => ({ user, loading, login, logout }), [user, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth phải được dùng bên trong AuthProvider')
  return value
}
