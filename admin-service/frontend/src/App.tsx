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
import { getHomeRoute } from './auth/roles'
import { TOKEN_KEY } from './auth/session'
import WarehouseLayout from './components/WarehouseLayout'
import ParcelAssignment from './pages/ParcelAssignment'
import WarehouseDashboard from './pages/warehouse/WarehouseDashboard'
import WarehousesPage from './pages/warehouse/WarehousesPage'
import ProductsPage from './pages/warehouse/ProductsPage'
import InventoryPage from './pages/warehouse/InventoryPage'
import ParcelsPage from './pages/warehouse/ParcelsPage'

function HomeRedirect() {
  const { user, loading } = useAuth()
  if (loading) return <div className="loading-panel"><Spin size="large" /></div>
  const home = localStorage.getItem(TOKEN_KEY) ? getHomeRoute(user) : '/login'
  return <Navigate to={home} replace />
}

export default function App() {
  return <BrowserRouter>
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<ProtectedRoute allowedRoles={['Admin']} />}>
        <Route element={<AdminLayout />}>
          <Route path="/" element={<div className="page-stack"><Dashboard /><WarehouseDashboard basePath="" /></div>} />
          <Route path="/users" element={<Users />} />
          <Route path="/shippers" element={<Shippers />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/roles" element={<Roles />} />
          <Route path="/tracking" element={<TrackingMap />} />
          <Route path="/parcel-assignment" element={<ParcelAssignment />} />
          <Route path="/warehouses" element={<WarehousesPage />} />
          <Route path="/products" element={<ProductsPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route path="/parcels" element={<ParcelsPage />} />
        </Route>
      </Route>
      <Route path="/warehouse" element={<ProtectedRoute allowedRoles={['Admin', 'WarehouseStaff']} />}>
        <Route element={<WarehouseLayout />}>
          <Route index element={<WarehouseDashboard />} />
          <Route path="warehouses" element={<WarehousesPage />} />
          <Route path="products" element={<ProductsPage />} />
          <Route path="inventory" element={<InventoryPage />} />
          <Route path="parcels" element={<ParcelsPage />} />
          <Route path="parcel-assignment" element={<ParcelAssignment />} />
          <Route path="profile" element={<Profile />} />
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
