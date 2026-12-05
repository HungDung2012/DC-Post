import { createContext, useContext, useMemo, useState, useEffect } from 'react'
import type { ReactNode } from 'react'
import api from '../api/client'

export type CurrentUser = {
  user_id: number
  full_name: string
  email: string
  phone?: string
  address?: string
  status: string
  roles: { role_id: number; role_name: string }[]
}

type AuthContextValue = {
  user: CurrentUser | null
  loading: boolean
  login: (email: string, password: string) => Promise<CurrentUser>
  logout: () => void
  refreshUser: () => Promise<CurrentUser>
}

const AuthContext = createContext<AuthContextValue | null>(null)
const TOKEN_KEY = 'shipment_token'
const USER_KEY = 'shipment_user'
const canUseSystem = (user: CurrentUser) =>
  user.roles?.some(role => role.role_name === 'Admin' || role.role_name === 'Shipper') ?? false

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(() => {
    const raw = localStorage.getItem(USER_KEY)
    try { return raw ? JSON.parse(raw) as CurrentUser : null } catch { return null }
  })
  const [loading, setLoading] = useState(!!localStorage.getItem(TOKEN_KEY))

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return
    api.get('/auth/me').then(response => {
      const currentUser = response.data.data as CurrentUser
      if (!canUseSystem(currentUser)) {
        localStorage.removeItem(TOKEN_KEY)
        localStorage.removeItem(USER_KEY)
        setUser(null)
        return
      }
      setUser(currentUser)
      localStorage.setItem(USER_KEY, JSON.stringify(currentUser))
    }).catch(() => {
      setUser(null)
      localStorage.removeItem(TOKEN_KEY)
      localStorage.removeItem(USER_KEY)
    }).finally(() => setLoading(false))
  }, [])

  const login = async (email: string, password: string) => {
    const response = await api.post('/auth/login', { email, password })
    const { token, user: currentUser } = response.data as { token: string; user: CurrentUser }
    if (!canUseSystem(currentUser)) throw new Error('Tài khoản chưa được cấp quyền truy cập hệ thống')
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(USER_KEY, JSON.stringify(currentUser))
    setUser(currentUser)
    return currentUser
  }

  const refreshUser = async () => {
    const response = await api.get('/auth/me')
    const currentUser = response.data.data as CurrentUser
    setUser(currentUser)
    localStorage.setItem(USER_KEY, JSON.stringify(currentUser))
    return currentUser
  }

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
    setUser(null)
    window.location.href = '/login'
  }

  const value = useMemo(() => ({ user, loading, login, logout, refreshUser }), [user, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth phải được dùng bên trong AuthProvider')
  return value
}
