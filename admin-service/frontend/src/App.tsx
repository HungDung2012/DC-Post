import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Spin } from 'antd'
import ProtectedRoute from './components/ProtectedRoute'
import AdminLayout from './components/AdminLayout'
import ShipperLayout from './components/ShipperLayout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Users from './pages/Users'
import Shops from './pages/Shops'
import Shippers from './pages/Shippers'
import Warehouses from './pages/Warehouses'
import Orders from './pages/Orders'
import Roles from './pages/Roles'
import Statistics from './pages/Statistics'
import Profile from './pages/Profile'
import ShipperOrders from './pages/ShipperOrders'
import ShipperProfile from './pages/ShipperProfile'
import { useAuth } from './auth/AuthContext'

function HomeRedirect() {
  const { user, loading } = useAuth()
  if (loading) return <div className="loading-panel"><Spin size="large" /></div>
  if (user?.roles.some(role => role.role_name === 'Admin')) return <Navigate to="/" replace />
  if (user?.roles.some(role => role.role_name === 'Shipper')) return <Navigate to="/delivery" replace />
  return <Navigate to="/login" replace />
}

export default function App() {
  return <BrowserRouter>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<ProtectedRoute allowedRoles={['Admin']} />}>
        <Route element={<AdminLayout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/users" element={<Users />} />
          <Route path="/shops" element={<Shops />} />
          <Route path="/shippers" element={<Shippers />} />
          <Route path="/warehouses" element={<Warehouses />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/statistics" element={<Statistics />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/roles" element={<Roles />} />
        </Route>
      </Route>
      <Route path="/delivery" element={<ProtectedRoute allowedRoles={['Shipper']} />}>
        <Route element={<ShipperLayout />}>
          <Route index element={<ShipperOrders />} />
          <Route path="profile" element={<ShipperProfile />} />
        </Route>
      </Route>
      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  </BrowserRouter>
}
