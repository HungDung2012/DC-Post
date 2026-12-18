import { Navigate, Outlet } from 'react-router-dom'
import { Spin } from 'antd'
import { useAuth } from '../auth/AuthContext'
import { getHomeRoute, hasAnyRole } from '../auth/roles'
import type { SystemRole } from '../auth/roles'
import { TOKEN_KEY } from '../auth/session'

type Props = { allowedRoles?: readonly SystemRole[] }

export default function ProtectedRoute({ allowedRoles = ['Admin'] }: Props) {
  const { user, loading } = useAuth()
  if (loading) return <div className="loading-panel"><Spin size="large" /></div>
  if (!user || !localStorage.getItem(TOKEN_KEY)) return <Navigate to="/login" replace />

  if (hasAnyRole(user, allowedRoles)) return <Outlet />
  return <Navigate to={getHomeRoute(user)} replace />
}
