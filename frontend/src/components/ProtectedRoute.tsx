import { Navigate, Outlet } from 'react-router-dom'
import { Spin } from 'antd'
import { useAuth } from '../auth/AuthContext'
export default function ProtectedRoute(){ const {user,loading}=useAuth(); if(loading)return <div className="loading-panel"><Spin size="large"/></div>; return user?.roles?.some(r=>r.role_name==='Admin')&&localStorage.getItem('shipment_admin_token') ? <Outlet/> : <Navigate to="/login" replace/> }
