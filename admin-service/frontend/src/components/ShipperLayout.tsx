import { Layout, Button, Space, Typography } from 'antd'
import { CarOutlined, LogoutOutlined, ContainerOutlined, UserOutlined } from '@ant-design/icons'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

const { Header, Content } = Layout

export default function ShipperLayout() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const currentTitle = location.pathname.endsWith('/profile') ? 'Thông tin tài khoản' : 'Đơn hàng được phân công'

  return (
    <Layout className="app-shell">
      <Header className="app-header">
        <NavLink to="/delivery" className="brand" aria-label="Danh sách đơn hàng">
          <div className="brand-mark"><ContainerOutlined /></div>
          <div className="brand-copy">
            <div className="brand-subtitle">SHIPMENT MANAGEMENT</div>
            <div className="brand-title">Cổng nhân viên vận chuyển</div>
          </div>
        </NavLink>
        <Space size={12}>
          <Typography.Text className="shipper-user-name">{user?.full_name}</Typography.Text>
          <Button icon={<LogoutOutlined />} onClick={logout}>Đăng xuất</Button>
        </Space>
      </Header>
      <Content className="shipper-content">
        <div className="shipper-nav">
          <NavLink to="/delivery" end className={({ isActive }) => isActive ? 'shipper-nav-link active' : 'shipper-nav-link'}>
            <CarOutlined /> Đơn hàng được phân công
          </NavLink>
          <NavLink to="/delivery/profile" className={({ isActive }) => isActive ? 'shipper-nav-link active' : 'shipper-nav-link'}>
            <UserOutlined /> Hồ sơ cá nhân
          </NavLink>
        </div>
        <div className="workspace-breadcrumb">Nhân viên vận chuyển <span>/</span> <strong>{currentTitle}</strong></div>
        <Outlet />
        <footer className="app-footer">Hệ thống quản lý vận đơn và theo dõi giao hàng</footer>
      </Content>
    </Layout>
  )
}
