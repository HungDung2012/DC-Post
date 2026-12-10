import { Avatar, Button, Card, Descriptions, Space, Tag, Typography } from 'antd'
import { SafetyCertificateOutlined, UserOutlined, LogoutOutlined, TeamOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

import { roleLabels } from '../auth/roles'

export default function Profile() {
  const { user, logout, isAdmin } = useAuth()

  return (
    <div className="page-stack profile-page">
      <div className="page-heading">
        <div>
          <span className="section-kicker">THÔNG TIN CÁ NHÂN</span>
          <Typography.Title level={2}>Tài khoản của tôi</Typography.Title>
          <Typography.Text type="secondary">Thông tin tài khoản đang sử dụng trong cổng ShipFlow.</Typography.Text>
        </div>
      </div>

      <Card bordered={false} className="profile-hero-card">
        <div className="profile-hero-main">
          <Avatar size={76} icon={<UserOutlined />} className="profile-large-avatar" />
          <div className="profile-hero-copy">
            <span className="section-kicker">HỒ SƠ NGƯỜI DÙNG</span>
            <Typography.Title level={3}>{user?.full_name || 'Tài khoản ShipFlow'}</Typography.Title>
            <span>{user?.email || 'Chưa cập nhật email'}</span>
            <div className="profile-role-tags">{user?.roles?.map(role => <Tag color="blue" key={role.role_id}>{(roleLabels as Record<string, string>)[role.role_name] || role.role_name}</Tag>)}</div>
          </div>
          <div className="profile-verified"><SafetyCertificateOutlined /><span>Đã xác thực<br />qua hệ thống</span></div>
        </div>
      </Card>

      <Card bordered={false} className="content-card" title={<Space><TeamOutlined /> Thông tin tài khoản</Space>}>
        <Descriptions column={{ xs: 1, sm: 2 }} className="profile-descriptions">
          <Descriptions.Item label="Họ và tên">{user?.full_name || '—'}</Descriptions.Item>
          <Descriptions.Item label="Địa chỉ email">{user?.email || '—'}</Descriptions.Item>
          <Descriptions.Item label="Số điện thoại">{user?.phone || 'Chưa cập nhật'}</Descriptions.Item>
          <Descriptions.Item label="Địa chỉ">{user?.address || 'Chưa cập nhật'}</Descriptions.Item>
          <Descriptions.Item label="Trạng thái"><Tag color="success">Đang hoạt động</Tag></Descriptions.Item>
          <Descriptions.Item label="Vai trò">{user?.roles?.map(role => (roleLabels as Record<string, string>)[role.role_name] || role.role_name).join(', ') || '—'}</Descriptions.Item>
        </Descriptions>
        <div className="profile-actions">
          {isAdmin && <Link to="/users"><Button type="primary">Quản lý tài khoản</Button></Link>}
          <Button icon={<LogoutOutlined />} onClick={logout}>Đăng xuất</Button>
        </div>
      </Card>
    </div>
  )
}
