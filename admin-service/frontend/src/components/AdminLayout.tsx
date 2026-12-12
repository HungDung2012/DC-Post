import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import {
  Avatar,
  Button,
  Drawer,
  Dropdown,
  Input,
  Layout,
  Menu,
  Space,
  Tag,
  Tooltip,
  Typography,
} from 'antd'
import type { MenuProps } from 'antd'
import {
  AppstoreOutlined,
  AuditOutlined,
  BarcodeOutlined,
  DatabaseOutlined,
  InboxOutlined,
  ShopOutlined,
  CarOutlined,
  ClockCircleOutlined,
  EnvironmentOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  SearchOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
  UserOutlined,
  ReloadOutlined,
  CloseOutlined,
} from '@ant-design/icons'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

const { Sider, Header, Content } = Layout

type NavItem = { key: string; label: string; icon: ReactNode }
type NavGroup = { label: string; items: NavItem[] }

const warehouseLinks: NavItem[] = [
  { key: '/warehouses', icon: <ShopOutlined />, label: 'Kho & Bưu cục' },
  { key: '/products', icon: <InboxOutlined />, label: 'Sản phẩm' },
  { key: '/inventory', icon: <DatabaseOutlined />, label: 'Tồn kho & Giao dịch' },
  { key: '/parcels', icon: <BarcodeOutlined />, label: 'Vận đơn & Quét hành trình' },
]
const profile: NavItem = { key: '/profile', icon: <UserOutlined />, label: 'Tài khoản của tôi' }
const adminGroups: NavGroup[] = [
  {
    label: 'Quản lý nhân sự & GPS',
    items: [
      { key: '/', icon: <AppstoreOutlined />, label: 'Tổng quan' },
      { key: '/shippers', icon: <CarOutlined />, label: 'Nhân viên vận chuyển' },
      { key: '/users', icon: <TeamOutlined />, label: 'Quản lý tài khoản' },
      { key: '/roles', icon: <SafetyCertificateOutlined />, label: 'Phân quyền' },
      { key: '/tracking', icon: <EnvironmentOutlined />, label: 'Theo dõi GPS' },
      { key: '/parcel-assignment', icon: <AuditOutlined />, label: 'Phân công kiện hàng' },
    ],
  },
  { label: 'Quản lý Kho & Vận đơn', items: warehouseLinks },
  { label: 'Cá nhân', items: [profile] },
]
const warehouseGroups: NavGroup[] = [
  {
    label: 'Quản lý Kho & Vận đơn',
    items: [
      { key: '/warehouse', icon: <AppstoreOutlined />, label: 'Tổng quan kho' },
      ...warehouseLinks.map(item => ({ ...item, key: '/warehouse' + item.key })),
    ],
  },
  { label: 'Cá nhân', items: [{ ...profile, key: '/warehouse/profile' }] },
]
function ShipFlowMark() {
  return <span className="shipflow-mark" aria-hidden="true"><i /><i /><i /></span>
}

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`shipflow-brand ${compact ? 'shipflow-brand-compact' : ''}`}>
      <ShipFlowMark />
      <span className="shipflow-brand-word">ship<span>flow</span></span>
    </div>
  )
}

function SidebarContent({
  groups,
  caption,
  selected,
  collapsed,
  onNavigate,
  onClose,
}: {
  groups: NavGroup[]
  caption: string
  selected: string
  collapsed: boolean
  onNavigate?: () => void
  onClose?: () => void
}) {
  const items: MenuProps['items'] = groups.map(group => ({
    type: 'group' as const,
    label: group.label,
    key: group.label,
    children: group.items.map(item => ({
      key: item.key,
      icon: item.icon,
      label: <NavLink to={item.key} onClick={onNavigate}>{item.label}</NavLink>,
    })),
  }))

  return (
    <div className="sidebar-inner">
      <div className="sidebar-brand-area">
        <div className="sidebar-brand-row"><Brand />{onClose && <Button type="text" className="sidebar-close-button" icon={<CloseOutlined />} onClick={onClose} aria-label="Đóng danh mục" />}</div>
        {!collapsed && <div className="sidebar-brand-caption">{caption}</div>}
      </div>
      <Menu
        mode="inline"
        theme="dark"
        selectedKeys={[selected]}
        items={items}
        inlineCollapsed={collapsed}
        className="side-menu"
      />
      {!collapsed && (
        <div className="sidebar-bottom">
          <div className="sidebar-security-icon"><SafetyCertificateOutlined /></div>
          <div>
            <strong>Không gian bảo mật</strong>
            <span>Quyền truy cập được kiểm soát</span>
          </div>
          <span className="sidebar-live-dot" />
        </div>
      )}
    </div>
  )
}

export default function AdminLayout() {
  return <OperationsLayout />
}

export function OperationsLayout({ warehouse = false }: { warehouse?: boolean }) {
  const groups = warehouse ? warehouseGroups : adminGroups
  const links = useMemo(() => groups.flatMap(group => group.items), [groups])
  const caption = warehouse ? 'VẬN HÀNH KHO' : 'QUẢN TRỊ VẬN HÀNH'
  const workspace = warehouse ? 'Không gian kho' : 'Không gian quản trị'
  const roleLabel = warehouse ? 'Nhân viên kho' : 'Quản trị viên'
  const [collapsed, setCollapsed] = useState(false)
  const [isMobile, setIsMobile] = useState(window.innerWidth < 992)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [search, setSearch] = useState('')
  const { user, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const media = window.matchMedia('(max-width: 991px)')
    const update = () => setIsMobile(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])

  const selected = location.pathname.replace(/\/$/, '') || '/'
  const currentTitle = links.find(item => item.key === selected)?.label ?? caption
  const dateLabel = new Intl.DateTimeFormat('vi-VN', {
    weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
  }).format(new Date())

  const filteredLinks = useMemo(() => links.filter(item =>
    item.label.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')),
  ), [links, search])

  const profileMenu: MenuProps['items'] = [
    { key: 'profile', icon: <UserOutlined />, label: 'Thông tin tài khoản' },
    { type: 'divider' },
    { key: 'logout', icon: <LogoutOutlined />, label: 'Đăng xuất', danger: true },
  ]

  const handleProfileMenu: MenuProps['onClick'] = ({ key }) => {
    if (key === 'profile') navigate(warehouse ? '/warehouse/profile' : '/profile')
    if (key === 'logout') logout()
  }

  const navigateTo = (path: string) => {
    navigate(path)
    setSearchOpen(false)
    setDrawerOpen(false)
  }

  return (
    <Layout className="app-shell">
      <Sider
        width={264}
        collapsedWidth={82}
        collapsed={collapsed}
        trigger={null}
        className={`app-sider ${isMobile ? 'app-sider-mobile-hidden' : ''}`}
      >
        <SidebarContent groups={groups} caption={caption} selected={selected} collapsed={collapsed} />
      </Sider>

      <Layout className="main-column">
        <Header className="app-header">
          <div className="header-leading">
            <Tooltip title={isMobile ? 'Mở danh mục' : collapsed ? 'Mở rộng danh mục' : 'Thu gọn danh mục'}>
              <Button
                type="text"
                className="header-menu-toggle"
                icon={isMobile ? <MenuUnfoldOutlined /> : collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                onClick={() => isMobile ? setDrawerOpen(true) : setCollapsed(value => !value)}
                aria-label="Mở hoặc thu gọn danh mục"
              />
            </Tooltip>
            <div className="header-page-context">
              <span className="header-overline">SHIPFLOW / {caption}</span>
              <strong>{currentTitle}</strong>
            </div>
          </div>

          <div className="header-trailing">
            <div className="header-date"><ClockCircleOutlined /><span>{dateLabel}</span></div>
            <Tooltip title="Tìm chức năng">
              <Button className="header-search" icon={<SearchOutlined />} onClick={() => { setSearch(''); setSearchOpen(true) }} aria-label="Tìm chức năng" />
            </Tooltip>
            <Tooltip title="Làm mới trang">
              <Button className="header-refresh" icon={<ReloadOutlined />} onClick={() => window.location.reload()} aria-label="Làm mới trang" />
            </Tooltip>
            <div className="header-user-divider" />
            <Dropdown menu={{ items: profileMenu, onClick: handleProfileMenu }} trigger={['click']} placement="bottomRight">
              <button type="button" className="header-user-button">
                <Avatar size={40} className="header-avatar" icon={<UserOutlined />} />
                <span className="header-user-copy">
                  <strong>{user?.full_name || roleLabel}</strong>
                  <small>{roleLabel}</small>
                </span>
                <span className="header-user-chevron">⌄</span>
              </button>
            </Dropdown>
          </div>
        </Header>

        <Content className="main-workspace">
          <div className="content-topline">
            <div className="content-breadcrumb"><span>ShipFlow</span><span className="breadcrumb-slash">/</span><strong>{currentTitle}</strong></div>
            <Tag bordered={false} className="workspace-status"><span className="status-pulse" /> {workspace}</Tag>
          </div>
          <div className="page-content"><Outlet /></div>
          <footer className="app-footer">
            <Brand compact />
            <span>{caption} · {new Date().getFullYear()}</span>
          </footer>
        </Content>
      </Layout>

      <Drawer
        placement="left"
        width={286}
        open={isMobile && drawerOpen}
        onClose={() => setDrawerOpen(false)}
        closeIcon={<CloseOutlined />}
        className="shipflow-mobile-drawer"
        styles={{ body: { padding: 0, background: '#0B1F3A' }, header: { display: 'none' } }}
      >
        <SidebarContent groups={groups} caption={caption} selected={selected} collapsed={false} onNavigate={() => setDrawerOpen(false)} onClose={() => setDrawerOpen(false)} />
      </Drawer>

      <Drawer
        title={<Space><SearchOutlined /> Tìm chức năng</Space>}
        width={390}
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        className="quick-search-drawer"
      >
        <Input
          autoFocus
          size="large"
          prefix={<SearchOutlined />}
          placeholder="Bạn muốn tìm chức năng nào?"
          value={search}
          onChange={event => setSearch(event.target.value)}
          allowClear
        />
        <div className="quick-search-results">
          {filteredLinks.map(item => (
            <Button key={item.key} block type="text" icon={item.icon} onClick={() => navigateTo(item.key)}>
              {item.label}
            </Button>
          ))}
          {!filteredLinks.length && <Typography.Text type="secondary">Không tìm thấy chức năng phù hợp.</Typography.Text>}
        </div>
      </Drawer>
    </Layout>
  )
}
