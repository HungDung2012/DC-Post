import { useState } from 'react'
import { Layout, Button, Typography, Avatar, Tag } from 'antd'
import { CarOutlined, LogoutOutlined, UserOutlined, EnvironmentOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { ShipperGPSProvider, useShipperGPS } from '../auth/ShipperGPSContext'

const { Header, Content } = Layout

function ShipFlowMark() {
  return <span className="shipflow-mark" aria-hidden="true"><i /><i /><i /></span>
}

export default function ShipperLayout() {
  return <ShipperGPSProvider><ShipperWorkspace /></ShipperGPSProvider>
}

function ShipperWorkspace() {
  const { user, logout } = useAuth()
  const { autoSharing, sharing, sendState, pauseForLogout } = useShipperGPS()
  const [loggingOut, setLoggingOut] = useState(false)
  const location = useLocation()
  const signOut = async () => {
    setLoggingOut(true)
    await pauseForLogout()
    await logout()
  }
  const currentTitle = location.pathname.endsWith('/profile')
    ? 'Hồ sơ cá nhân'
    : location.pathname.endsWith('/location')
      ? 'Chia sẻ vị trí GPS'
      : 'Đơn hàng được phân công'

  return (
    <Layout className="shipper-shell">
      <div className="shipper-announcement">
        <span className="announcement-dot" /> Giao hàng đáng tin cậy, kết nối mọi hành trình <span className="announcement-divider">·</span> Cổng làm việc ShipFlow
      </div>
      <Header className="shipper-header">
        <NavLink to="/delivery" className="shipper-brand" aria-label="Cổng làm việc ShipFlow">
          <ShipFlowMark />
          <span>ship<span>flow</span></span>
          <Tag bordered={false}>NHÂN VIÊN</Tag>
        </NavLink>
        <div className="shipper-header-right">
          <div className="shipper-identity">
            <Avatar size={38} icon={<UserOutlined />} />
            <span><strong>{user?.full_name || 'Nhân viên vận chuyển'}</strong><small>Nhân viên vận chuyển</small></span>
          </div>
          {autoSharing && <Tag color={sharing && sendState !== 'error' ? 'success' : 'warning'}>
            {sendState === 'error' ? 'Cần kiểm tra định vị' : 'Tự động chia sẻ vị trí'}
          </Tag>}
          <Button icon={<LogoutOutlined />} onClick={() => void signOut()} loading={loggingOut} className="shipper-logout">Đăng xuất</Button>
        </div>
      </Header>

      <Content className="shipper-content">
        <section className="shipper-welcome-banner">
          <div className="shipper-welcome-copy">
            <span className="shipper-welcome-kicker"><SafetyCertificateOutlined /> CỔNG LÀM VIỆC SHIPPER</span>
            <Typography.Title level={2}>Chào {user?.full_name?.split(' ').slice(-1)[0] || 'bạn'}, sẵn sàng cho hành trình hôm nay?</Typography.Title>
            <Typography.Paragraph>Quản lý đơn được phân công, cập nhật tiến trình giao hàng và chủ động chia sẻ vị trí của bạn.</Typography.Paragraph>
          </div>
          <div className="shipper-welcome-photo" aria-hidden="true" />
          <div className="shipper-welcome-stamp"><span className="stamp-dot" /> Hành trình an toàn</div>
        </section>

        <nav className="shipper-nav" aria-label="Danh mục Shipper">
          <NavLink to="/delivery" end className={({ isActive }) => isActive ? 'shipper-nav-link active' : 'shipper-nav-link'}>
            <CarOutlined /> Đơn hàng được phân công
          </NavLink>
          <NavLink to="/delivery/profile" className={({ isActive }) => isActive ? 'shipper-nav-link active' : 'shipper-nav-link'}>
            <UserOutlined /> Hồ sơ cá nhân
          </NavLink>
          <NavLink to="/delivery/location" className={({ isActive }) => isActive ? 'shipper-nav-link active' : 'shipper-nav-link'}>
            <EnvironmentOutlined /> Chia sẻ vị trí GPS
          </NavLink>
        </nav>

        <div className="content-topline shipper-content-topline">
          <div className="content-breadcrumb"><span>ShipFlow</span><span className="breadcrumb-slash">/</span><strong>{currentTitle}</strong></div>
          <Tag bordered={false} className="workspace-status"><span className="status-pulse" /> Khu vực cá nhân</Tag>
        </div>
        <div className="shipper-page-content"><Outlet /></div>
        <footer className="shipper-footer"><span>ship<span>flow</span></span><small>Mỗi hành trình đều bắt đầu từ sự tận tâm.</small></footer>
      </Content>
    </Layout>
  )
}
