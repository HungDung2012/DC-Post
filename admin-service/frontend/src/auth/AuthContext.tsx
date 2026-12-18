import { createContext, useContext, useMemo, useState, useEffect } from 'react'
import type { ReactNode } from 'react'
import api from '../api/client'
import { canUseSystem, hasAnyRole, isAdmin, isShipper, isWarehouseStaff } from './roles'
import type { SystemRole } from './roles'
import { clearSession, TOKEN_KEY, USER_KEY } from './session'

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
  logout: () => Promise<void>
  refreshUser: () => Promise<CurrentUser>
  hasRole: (name: SystemRole) => boolean
  isAdmin: boolean
  isWarehouseStaff: boolean
  isShipper: boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return null
    const raw = localStorage.getItem(USER_KEY)
    try { return raw ? JSON.parse(raw) as CurrentUser : null } catch { return null }
  })
  const [loading, setLoading] = useState(!!localStorage.getItem(TOKEN_KEY))

  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return
    api.get('/auth/me').then(response => {
      const currentUser = response.data.data as CurrentUser
      if (!canUseSystem(currentUser)) {
        clearSession()
        setUser(null)
        return
      }
      setUser(currentUser)
      localStorage.setItem(USER_KEY, JSON.stringify(currentUser))
    }).catch(() => {
      setUser(null)
      clearSession()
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

  const logout = async () => {
    await api.post('/auth/logout').catch(() => {})
    clearSession()
    setUser(null)
    window.location.href = '/login'
  }

  const value = useMemo(() => ({
    user, loading, login, logout, refreshUser,
    hasRole: (role: SystemRole) => hasAnyRole(user, [role]),
    isAdmin: isAdmin(user),
    isWarehouseStaff: isWarehouseStaff(user),
    isShipper: isShipper(user),
  }), [user, loading])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth phải được dùng bên trong AuthProvider')
  return value
}
