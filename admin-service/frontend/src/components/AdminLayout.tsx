import { Layout, Menu, Dropdown, Typography, Space, Button, Drawer, Input, Tooltip } from 'antd'
import type { MenuProps } from 'antd'
import { HomeOutlined, UserOutlined, TeamOutlined, ShopOutlined, CarOutlined, InboxOutlined, ContainerOutlined, SafetyCertificateOutlined, LogoutOutlined, MenuFoldOutlined, MenuUnfoldOutlined, BarChartOutlined, DownOutlined, SearchOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

const { Sider, Header, Content } = Layout
const groups = [
  { label:'Chính', items:[{key:'/',icon:<HomeOutlined/>,label:'Tổng quan'}, {key:'/orders',icon:<ContainerOutlined/>,label:'Quản lý vận đơn'}, {key:'/statistics',icon:<BarChartOutlined/>,label:'Báo cáo thống kê'}]},
  { label:'Quản lý vận hành', items:[{key:'/shops',icon:<ShopOutlined/>,label:'Quản lý Shop'}, {key:'/shippers',icon:<CarOutlined/>,label:'Nhân viên vận chuyển'}, {key:'/warehouses',icon:<InboxOutlined/>,label:'Quản lý kho'}]},
  { label:'Hệ thống', items:[{key:'/users',icon:<TeamOutlined/>,label:'Quản lý tài khoản'}, {key:'/roles',icon:<SafetyCertificateOutlined/>,label:'Phân quyền người dùng'}, {key:'/profile',icon:<UserOutlined/>,label:'Tài khoản của tôi'}]}
]
const links=groups.flatMap(group=>group.items)
export default function AdminLayout(){
  const [collapsed,setCollapsed]=useState(false)
  const [mobile,setMobile]=useState(false)
  const [drawer,setDrawer]=useState(false)
  const [searchOpen,setSearchOpen]=useState(false)
  const [search,setSearch]=useState('')
  const {user,logout}=useAuth()
  const location=useLocation()
  const navigate=useNavigate()
  const selected=location.pathname==='/'?'/':`/${location.pathname.split('/')[1]}`
  const current=links.find(item=>item.key===selected)?.label||'Quản trị'
  const menu:MenuProps['items']=groups.map(g=>({type:'group',label:g.label,key:g.label,children:g.items.map(item=>({key:item.key,icon:item.icon,label:<NavLink to={item.key} onClick={()=>setDrawer(false)}>{item.label}</NavLink>}))}))
  const sidebar=<Menu mode="inline" theme="light" selectedKeys={[selected]} items={menu} className="side-menu" inlineCollapsed={!mobile&&collapsed}/>
  return <Layout className="app-shell">
    <Header className="app-header">
      <div className="header-left">
        <NavLink to="/" className="brand" aria-label="Trang tổng quan">
          <div className="brand-mark"><ContainerOutlined/></div>
          <div className="brand-copy"><div className="brand-subtitle">SHIPMENT MANAGEMENT</div><div className="brand-title">Hệ thống Quản lý Vận đơn</div></div>
        </NavLink>
        <Tooltip title="Thu gọn / mở menu"><Button type="text" className="collapse-btn" aria-label="Thu gọn hoặc mở menu" icon={collapsed?<MenuUnfoldOutlined/>:<MenuFoldOutlined/>} onClick={()=>mobile?setDrawer(v=>!v):setCollapsed(v=>!v)}/></Tooltip>
      </div>
      <Space size={14}>
        <Tooltip title="Tìm chức năng"><Button type="text" aria-label="Tìm chức năng" className="header-icon" icon={<SearchOutlined/>} onClick={()=>{setSearch('');setSearchOpen(true)}}/></Tooltip>
        <Dropdown trigger={['click']} menu={{items:[{key:'profile',icon:<UserOutlined/>,label:'Thông tin tài khoản',onClick:()=>navigate('/profile')},{type:'divider'},{key:'logout',icon:<LogoutOutlined/>,label:'Đăng xuất',onClick:logout}]}}>
          <Button className="profile-trigger"><UserOutlined/><span className="profile-name">{user?.full_name||'Quản trị viên'}</span><DownOutlined className="profile-arrow"/></Button>
        </Dropdown>
      </Space>
    </Header>
    <Layout hasSider className="workspace">
      <Sider theme="light" width={244} collapsedWidth={64} collapsed={collapsed} breakpoint="lg" onBreakpoint={broken=>{setMobile(broken);setCollapsed(broken);if(!broken)setDrawer(false)}} trigger={null} className={`app-sider ${mobile?'mobile-sider':''}`}>
        {sidebar}
        {!collapsed&&<div className="sider-footer"><SafetyCertificateOutlined/> Phiên quản trị</div>}
      </Sider>
      <Layout className="main-workspace"><Content className="page-content"><div className="workspace-breadcrumb">Quản trị hệ thống <span>/</span> <strong>{current}</strong></div><Outlet/></Content><footer className="app-footer">Hệ thống quản lý vận đơn và theo dõi giao hàng</footer></Layout>
    </Layout>
    <Drawer title="Quản trị hệ thống" placement="left" width={285} open={mobile&&drawer} onClose={()=>setDrawer(false)} className="mobile-menu-drawer">{sidebar}</Drawer>
    <Drawer title="Tìm chức năng" width={400} open={searchOpen} onClose={()=>setSearchOpen(false)}><Input autoFocus prefix={<SearchOutlined/>} placeholder="Nhập tên chức năng..." value={search} onChange={e=>setSearch(e.target.value)}/><div className="quick-search-results">{links.filter(item=>item.label.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi'))).map(item=><Button key={item.key} block type="text" icon={item.icon} onClick={()=>{navigate(item.key);setSearchOpen(false)}}>{item.label}</Button>)}{!links.some(item=>item.label.toLocaleLowerCase('vi').includes(search.toLocaleLowerCase('vi')))&&<Typography.Text type="secondary">Không tìm thấy chức năng phù hợp.</Typography.Text>}</div></Drawer>
  </Layout>
}
