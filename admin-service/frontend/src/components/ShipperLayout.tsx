import { useState } from 'react'
import { Avatar, Button, Drawer, Dropdown, Layout, Menu, Tag, Tooltip, Typography } from 'antd'
import type { MenuProps } from 'antd'
import {
  CarOutlined, ContainerOutlined, LogoutOutlined, MenuOutlined,
  UserOutlined, DownOutlined, SafetyCertificateOutlined
} from '@ant-design/icons'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

const { Header, Sider, Content } = Layout

export default function ShipperLayout() {
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const selectedKey = location.pathname.endsWith('/profile') ? '/delivery/profile' : '/delivery'
  const firstLetter = user?.full_name?.trim()?.charAt(0)?.toLocaleUpperCase('vi') || 'N'

  const navItems: MenuProps['items'] = [
    { key: '/delivery', icon: <CarOutlined />, label: 'Đơn hàng được phân công' },
    { key: '/delivery/profile', icon: <UserOutlined />, label: 'Thông tin tài khoản' }
  ]

  const goTo = (key: string) => {
    navigate(key)
    setMobileMenuOpen(false)
  }

  const renderMenu = () => <Menu
    mode="inline"
    selectedKeys={[selectedKey]}
    items={navItems}
    className="shipper-side-menu"
    onClick={({ key }) => goTo(String(key))}
  />

  const accountMenu: MenuProps = {
    items: [
      { key: 'profile', icon: <UserOutlined />, label: 'Thông tin tài khoản' },
      { type: 'divider' },
      { key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất', danger: true }
    ],
    onClick: ({ key }) => {
      if (key === 'profile') navigate('/delivery/profile')
      if (key === 'logout') logout()
    }
  }

  return (
    <Layout className="shipper-shell">
      <Header className="app-header shipper-header">
        <div className="header-left">
          <Tooltip title="Mở menu">
            <Button
              type="text"
              className="shipper-mobile-menu-button"
              icon={<MenuOutlined />}
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu"
            />
          </Tooltip>
          <div className="brand">
            <div className="brand-mark"><ContainerOutlined /></div>
            <div className="brand-copy">
              <div className="brand-subtitle">SHIPMENT MANAGEMENT</div>
              <div className="brand-title">Cổng nhân viên vận chuyển</div>
            </div>
          </div>
          <Tag color="red" className="shipper-header-tag">KHU VỰC GIAO NHẬN</Tag>
        </div>

        <Dropdown trigger={['click']} menu={accountMenu} placement="bottomRight">
          <Button className="shipper-account-button">
            <Avatar size={30} className="shipper-avatar">{firstLetter}</Avatar>
            <span className="shipper-user-name">{user?.full_name || 'Nhân viên vận chuyển'}</span>
            <DownOutlined className="profile-arrow" />
          </Button>
        </Dropdown>
      </Header>

      <Layout hasSider className="shipper-workspace">
        <Sider width={248} theme="light" breakpoint="lg" collapsedWidth={0} trigger={null} className="shipper-sider">
          <div className="shipper-sider-heading">
            <span className="shipper-sider-caption">KHÔNG GIAN LÀM VIỆC</span>
            <Typography.Text type="secondary">Chức năng nhân viên</Typography.Text>
          </div>
          {renderMenu()}
          <div className="shipper-sider-account">
            <Avatar size={38} className="shipper-avatar">{firstLetter}</Avatar>
            <div className="shipper-sider-account-copy">
              <strong>{user?.full_name || 'Nhân viên'}</strong>
              <span><SafetyCertificateOutlined /> Tài khoản đang hoạt động</span>
            </div>
          </div>
        </Sider>

        <Layout className="shipper-main">
          <Content className="shipper-page-content">
            <div className="workspace-breadcrumb">
              Nhân viên vận chuyển <span>/</span>
              <strong>{selectedKey === '/delivery/profile' ? 'Thông tin tài khoản' : 'Đơn hàng được phân công'}</strong>
            </div>
            <Outlet />
          </Content>
          <footer className="app-footer">Hệ thống quản lý vận đơn và theo dõi giao hàng</footer>
        </Layout>
      </Layout>

      <Drawer
        title="Cổng nhân viên vận chuyển"
        placement="left"
        width={290}
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        className="shipper-mobile-drawer"
      >
        {renderMenu()}
      </Drawer>
    </Layout>
  )
}
