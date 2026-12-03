import { Button, Card, Descriptions, Tag, Typography } from 'antd'
import { useAuth } from '../auth/AuthContext'
import { useNavigate } from 'react-router-dom'

export default function ShipperProfile() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  return <div className="page-stack">
    <div className="page-heading">
      <div>
        <Typography.Title level={2}>Thông tin tài khoản</Typography.Title>
        <Typography.Text type="secondary">Thông tin đăng nhập của nhân viên vận chuyển.</Typography.Text>
      </div>
    </div>
    <Card bordered={false} className="content-card">
      <Descriptions bordered column={1}>
        <Descriptions.Item label="Họ và tên">{user?.full_name || '—'}</Descriptions.Item>
        <Descriptions.Item label="Email">{user?.email || '—'}</Descriptions.Item>
        <Descriptions.Item label="Số điện thoại">{user?.phone || '—'}</Descriptions.Item>
        <Descriptions.Item label="Địa chỉ">{user?.address || '—'}</Descriptions.Item>
        <Descriptions.Item label="Vai trò"><Tag color="blue">Nhân viên vận chuyển</Tag></Descriptions.Item>
        <Descriptions.Item label="Trạng thái"><Tag color="success">Đang hoạt động</Tag></Descriptions.Item>
      </Descriptions>
      <div style={{ marginTop: 20, display: 'flex', gap: 12 }}>
        <Button onClick={() => navigate('/delivery')}>Quay lại danh sách đơn</Button>
        <Button onClick={logout}>Đăng xuất</Button>
      </div>
    </Card>
  </div>
}
