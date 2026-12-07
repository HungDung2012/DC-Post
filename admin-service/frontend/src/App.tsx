import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Spin } from 'antd'
import ProtectedRoute from './components/ProtectedRoute'
import AdminLayout from './components/AdminLayout'
import ShipperLayout from './components/ShipperLayout'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Users from './pages/Users'
import Shippers from './pages/Shippers'
import Roles from './pages/Roles'
import Profile from './pages/Profile'
import ShipperOrders from './pages/ShipperOrders'
import ShipperProfile from './pages/ShipperProfile'
import TrackingMap from './pages/TrackingMap'
import ShipperLocation from './pages/ShipperLocation'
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
          <Route path="/shippers" element={<Shippers />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/roles" element={<Roles />} />
          <Route path="/tracking" element={<TrackingMap />} />
        </Route>
      </Route>
      <Route path="/delivery" element={<ProtectedRoute allowedRoles={['Shipper']} />}>
        <Route element={<ShipperLayout />}>
          <Route index element={<ShipperOrders />} />
          <Route path="profile" element={<ShipperProfile />} />
          <Route path="location" element={<ShipperLocation />} />
        </Route>
      </Route>
      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  </BrowserRouter>
}
