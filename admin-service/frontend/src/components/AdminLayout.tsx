import { Layout, Menu, Dropdown, Typography, Space, Button, Drawer, Input, Tooltip, Avatar } from 'antd'
import type { MenuProps } from 'antd'
import {
  HomeOutlined, UserOutlined, TeamOutlined, CarOutlined, SafetyCertificateOutlined,
  EnvironmentOutlined, LogoutOutlined, MenuFoldOutlined, MenuUnfoldOutlined,
  DownOutlined, SearchOutlined, SettingOutlined, AppstoreOutlined
} from '@ant-design/icons'
import { useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

const { Sider, Header, Content } = Layout
const groups = [
  { label: 'TỔNG QUAN', items: [{ key: '/', icon: <HomeOutlined />, label: 'Tổng quan' }] },
  { label: 'QUẢN LÝ HỆ THỐNG', items: [
    { key: '/shippers', icon: <CarOutlined />, label: 'Nhân viên vận chuyển' },
    { key: '/users', icon: <TeamOutlined />, label: 'Quản lý tài khoản' },
    { key: '/roles', icon: <SafetyCertificateOutlined />, label: 'Phân quyền Shipper' },
    { key: '/tracking', icon: <EnvironmentOutlined />, label: 'Theo dõi GPS' }
  ] },
  { label: 'CÁ NHÂN', items: [{ key: '/profile', icon: <UserOutlined />, label: 'Tài khoản của tôi' }] }
]
const links = groups.flatMap(group => group.items)

export default function AdminLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const selected = location.pathname === '/' ? '/' : `/${location.pathname.split('/')[1]}`
  const current = links.find(item => item.key === selected)?.label || 'Quản trị'
  const initials = (user?.full_name || 'QT').trim().split(/\s+/).slice(-2).map(part => part[0]).join('').toUpperCase()
  const today = useMemo(() => new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date()), [])

  const menu: MenuProps['items'] = groups.map(group => ({
    type: 'group', label: group.label, key: group.label,
    children: group.items.map(item => ({
      key: item.key, icon: item.icon,
      label: <NavLink to={item.key} onClick={() => setDrawer(false)}>{item.label}</NavLink>
    }))
  }))

  const sidebar = <>
    <div className="sider-section-label">DANH MỤC</div>
    <Menu mode="inline" theme="light" selectedKeys={[selected]} items={menu} className="side-menu" inlineCollapsed={!mobile && collapsed} />
    {!collapsed && <div className="sider-bottom-card">
      <div className="sider-bottom-icon"><AppstoreOutlined /></div>
      <div><strong>Không gian quản trị</strong><span>Quản lý tập trung</span></div>
      <span className="sider-online-dot" />
    </div>}
  </>

  return <Layout className="app-shell redesigned-shell">
    <Header className="app-header">
      <div className="header-left">
        <NavLink to="/" className="brand" aria-label="Trang tổng quan">
          <div className="brand-mark brand-mark-image"><img src="/ptit-logo-transparent.png" alt="PTIT" /></div>
          <div className="brand-copy"><div className="brand-subtitle">PTIT · SHIPMENT MANAGEMENT</div><div className="brand-title">Hệ thống Quản lý Vận đơn</div></div>
        </NavLink>
        <Tooltip title="Thu gọn / mở menu"><Button type="text" className="collapse-btn" aria-label="Thu gọn hoặc mở menu" icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />} onClick={() => mobile ? setDrawer(value => !value) : setCollapsed(value => !value)} /></Tooltip>
      </div>

      <div className="header-context"><span className="header-context-dot" /> <span>KHÔNG GIAN QUẢN TRỊ</span></div>

      <Space size={12} className="header-actions">
        <span className="header-date">{today}</span>
        <Tooltip title="Tìm chức năng"><Button type="text" aria-label="Tìm chức năng" className="header-icon" icon={<SearchOutlined />} onClick={() => { setSearch(''); setSearchOpen(true) }} /></Tooltip>
        <Dropdown trigger={['click']} menu={{ items: [
          { key: 'profile', icon: <UserOutlined />, label: 'Thông tin tài khoản', onClick: () => navigate('/profile') },
          { key: 'settings', icon: <SettingOutlined />, label: 'Quản lý tài khoản', onClick: () => navigate('/users') },
          { type: 'divider' },
          { key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất', danger: true, onClick: logout }
        ] }}>
          <Button className="profile-trigger">
            <Avatar size={30} className="profile-avatar">{initials}</Avatar>
            <span className="profile-trigger-copy"><strong>{user?.full_name || 'Quản trị viên'}</strong><small>Quản trị viên</small></span>
            <DownOutlined className="profile-arrow" />
          </Button>
        </Dropdown>
      </Space>
    </Header>

    <Layout hasSider className="workspace">
      <Sider theme="light" width={258} collapsedWidth={76} collapsed={collapsed} breakpoint="lg" onBreakpoint={broken => { setMobile(broken); setCollapsed(broken); if (!broken) setDrawer(false) }} trigger={null} className={`app-sider ${mobile ? 'mobile-sider' : ''}`}>
        <div className="sider-intro"><span className="sider-intro-kicker">MENU CHÍNH</span><strong>Điều hướng</strong></div>
        {sidebar}
        {!collapsed && <div className="sider-version">PTIT SHIPMENT · LOCAL SYSTEM <span>v1.0</span></div>}
      </Sider>
      <Layout className="main-workspace">
        <Content className="page-content">
          <div className="workspace-breadcrumb"><span>Quản trị hệ thống</span><b>/</b><strong>{current}</strong></div>
          <Outlet />
        </Content>
        <footer className="app-footer"><span>PTIT</span><i /> Hệ thống Quản lý Vận đơn <i /> Phân hệ quản trị</footer>
      </Layout>
    </Layout>

    <Drawer title="Điều hướng hệ thống" placement="left" width={290} open={mobile && drawer} onClose={() => setDrawer(false)} className="mobile-menu-drawer">
      {sidebar}
    </Drawer>
    <Drawer title="Tìm chức năng" width={400} open={searchOpen} onClose={() => setSearchOpen(false)}>
      <Input autoFocus prefix={<SearchOutlined />} placeholder="Nhập tên chức năng..." value={search} onChange={event => setSearch(event.target.value)} />
      <div className="quick-search-results">
        {links.filter(item => item.label.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi'))).map(item => <Button key={item.key} block type="text" icon={item.icon} onClick={() => { navigate(item.key); setSearchOpen(false) }}>{item.label}</Button>)}
        {!links.some(item => item.label.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi'))) && <Typography.Text type="secondary">Không tìm thấy chức năng phù hợp.</Typography.Text>}
      </div>
    </Drawer>
  </Layout>
}
