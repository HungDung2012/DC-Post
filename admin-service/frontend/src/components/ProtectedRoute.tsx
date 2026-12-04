import { Navigate, Outlet } from 'react-router-dom'
import { Spin } from 'antd'
import { useAuth } from '../auth/AuthContext'

type Props = { allowedRoles?: string[] }

export default function ProtectedRoute({ allowedRoles = ['Admin'] }: Props) {
  const { user, loading } = useAuth()
  if (loading) return <div className="loading-panel"><Spin size="large" /></div>
  if (!user || !localStorage.getItem('shipment_token')) return <Navigate to="/login" replace />

  const allowed = user.roles?.some(role => allowedRoles.includes(role.role_name))
  if (allowed) return <Outlet />

  const home = user.roles?.some(role => role.role_name === 'Shipper') ? '/delivery' : '/'
  return <Navigate to={home} replace />
}
