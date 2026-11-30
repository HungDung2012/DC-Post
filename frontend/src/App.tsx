import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import AdminLayout from './components/AdminLayout'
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

export default function App() {
  return <BrowserRouter>
    <Routes>
      <Route path="/login" element={<Login/>}/>
      <Route element={<ProtectedRoute/>}>
        <Route element={<AdminLayout/>}>
          <Route index element={<Dashboard/>}/>
          <Route path="users" element={<Users/>}/>
          <Route path="shops" element={<Shops/>}/>
          <Route path="shippers" element={<Shippers/>}/>
          <Route path="warehouses" element={<Warehouses/>}/>
          <Route path="orders" element={<Orders/>}/>
          <Route path="statistics" element={<Statistics/>}/>
          <Route path="profile" element={<Profile/>}/>
          <Route path="roles" element={<Roles/>}/>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace/>}/>
    </Routes>
  </BrowserRouter>
}
