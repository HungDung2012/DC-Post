import { Layout, Button, Space, Typography, Avatar, Dropdown } from 'antd'
import { CarOutlined, LogoutOutlined, UserOutlined, EnvironmentOutlined, DownOutlined, ContainerOutlined } from '@ant-design/icons'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

const { Header, Content } = Layout

export default function ShipperLayout() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const currentTitle = location.pathname.endsWith('/profile') ? 'Hồ sơ cá nhân' : location.pathname.endsWith('/location') ? 'Chia sẻ vị trí GPS' : 'Đơn hàng được phân công'
  const initials = (user?.full_name || 'NV').trim().split(/\s+/).slice(-2).map(part => part[0]).join('').toUpperCase()

  return (
    <Layout className="app-shell shipper-shell">
      <Header className="app-header shipper-header">
        <NavLink to="/delivery" className="brand" aria-label="Danh sách đơn hàng">
          <div className="brand-mark brand-mark-image"><img src="/ptit-logo-transparent.png" alt="PTIT" /></div>
          <div className="brand-copy"><div className="brand-subtitle">PTIT · SHIPMENT MANAGEMENT</div><div className="brand-title">Hệ thống Quản lý Vận đơn</div></div>
        </NavLink>
        <div className="header-context shipper-context"><span className="header-context-dot" /> KHU VỰC NHÂN VIÊN</div>
        <Space size={12} className="shipper-header-actions">
          <Dropdown trigger={['click']} menu={{ items: [
            { key: 'profile', icon: <UserOutlined />, label: 'Hồ sơ cá nhân', onClick: () => navigate('/delivery/profile') },
            { type: 'divider' },
            { key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất', danger: true, onClick: logout }
          ] }}>
            <Button className="profile-trigger"><Avatar size={30} className="profile-avatar">{initials}</Avatar><span className="profile-trigger-copy"><strong>{user?.full_name}</strong><small>Nhân viên vận chuyển</small></span><DownOutlined className="profile-arrow" /></Button>
          </Dropdown>
        </Space>
      </Header>
      <Content className="shipper-content">
        <div className="shipper-welcome-strip">
          <div><span className="shipper-kicker">KHU VỰC LÀM VIỆC</span><Typography.Title level={3}>{currentTitle}</Typography.Title><Typography.Text type="secondary">Xin chào, {user?.full_name || 'Nhân viên vận chuyển'}</Typography.Text></div>
          <div className="shipper-strip-mark"><ContainerOutlined /></div>
        </div>
        <nav className="shipper-nav">
          <NavLink to="/delivery" end className={({ isActive }) => isActive ? 'shipper-nav-link active' : 'shipper-nav-link'}><CarOutlined /> Đơn hàng được phân công</NavLink>
          <NavLink to="/delivery/profile" className={({ isActive }) => isActive ? 'shipper-nav-link active' : 'shipper-nav-link'}><UserOutlined /> Hồ sơ cá nhân</NavLink>
          <NavLink to="/delivery/location" className={({ isActive }) => isActive ? 'shipper-nav-link active' : 'shipper-nav-link'}><EnvironmentOutlined /> Chia sẻ vị trí GPS</NavLink>
        </nav>
        <div className="workspace-breadcrumb"><span>Nhân viên vận chuyển</span><b>/</b><strong>{currentTitle}</strong></div>
        <Outlet />
        <footer className="app-footer"><span>PTIT</span><i /> Hệ thống Quản lý Vận đơn <i /> Khu vực nhân viên</footer>
      </Content>
    </Layout>
  )
}
