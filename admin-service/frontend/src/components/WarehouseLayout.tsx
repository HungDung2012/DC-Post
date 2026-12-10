import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { warehouseAdminRedirect } from '../auth/roles'
import { OperationsLayout } from './AdminLayout'

export default function WarehouseLayout() {
  const { user } = useAuth()
  const { pathname, search, hash } = useLocation()
  const adminPath = warehouseAdminRedirect(user, pathname)
  if (adminPath) return <Navigate to={{ pathname: adminPath, search, hash }} replace />
  return <OperationsLayout warehouse />
}
