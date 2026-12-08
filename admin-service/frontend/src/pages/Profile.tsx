import { Avatar, Button, Card, Descriptions, Tag, Typography } from 'antd'
import { LogoutOutlined, UserOutlined, SafetyCertificateOutlined, SettingOutlined } from '@ant-design/icons'
import { useAuth } from '../auth/AuthContext'
import { Link } from 'react-router-dom'

export default function Profile() {
  const { user, logout } = useAuth()
  const initials = (user?.full_name || 'QT').trim().split(/\s+/).slice(-2).map(part => part[0]).join('').toUpperCase()
  return <div className="page-stack profile-page">
    <div className="page-heading"><div><span className="section-kicker">THÔNG TIN CÁ NHÂN</span><Typography.Title level={2}>Tài khoản của tôi</Typography.Title><Typography.Text type="secondary">Thông tin tài khoản đang sử dụng trong phiên làm việc.</Typography.Text></div></div>
    <div className="profile-overview-card">
      <div className="profile-overview-cover" />
      <div className="profile-overview-content"><Avatar size={76} className="profile-large-avatar">{initials}</Avatar><div className="profile-overview-name"><h3>{user?.full_name}</h3><span>{user?.email}</span></div><Tag color="success">Đang hoạt động</Tag></div>
    </div>
    <Card bordered={false} className="content-card profile-details-card">
      <div className="profile-section-title"><div className="profile-section-icon"><UserOutlined /></div><div><strong>Thông tin tài khoản</strong><span>Thông tin định danh và quyền truy cập</span></div></div>
      <Descriptions column={{ xs: 1, sm: 2 }} className="profile-descriptions">
        <Descriptions.Item label="Họ và tên">{user?.full_name || '—'}</Descriptions.Item>
        <Descriptions.Item label="Địa chỉ email">{user?.email || '—'}</Descriptions.Item>
        <Descriptions.Item label="Vai trò">{user?.roles?.map(role => <Tag key={role.role_id} color="blue">{role.role_name === 'Admin' ? 'Quản trị viên' : role.role_name}</Tag>)}</Descriptions.Item>
        <Descriptions.Item label="Trạng thái"><Tag color="success">Đang hoạt động</Tag></Descriptions.Item>
      </Descriptions>
      <div className="profile-actions"><Link to="/users"><Button icon={<SettingOutlined />}>Quản lý tài khoản</Button></Link><Button danger icon={<LogoutOutlined />} onClick={logout}>Đăng xuất</Button></div>
    </Card>
    <div className="profile-security-note"><SafetyCertificateOutlined /><span>Thông tin tài khoản được bảo vệ bằng xác thực JWT. Quyền truy cập được kiểm tra ở phía máy chủ.</span></div>
  </div>
}
