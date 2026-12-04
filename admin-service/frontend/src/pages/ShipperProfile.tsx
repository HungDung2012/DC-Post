import { useEffect, useState } from 'react'
import { Alert, Avatar, Button, Card, Col, Descriptions, Row, Space, Spin, Tag, Typography } from 'antd'
import { CarOutlined, LogoutOutlined, MailOutlined, PhoneOutlined, UserOutlined } from '@ant-design/icons'
import { useAuth } from '../auth/AuthContext'
import { useNavigate } from 'react-router-dom'
import api from '../api/client'

type ShipperProfileData = {
  full_name: string
  email: string
  phone: string
  address: string
  area: string
  vehicle_plate: string
  notes: string
  status: string
}

export default function ShipperProfile() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [profile, setProfile] = useState<ShipperProfileData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const firstLetter = user?.full_name?.trim()?.charAt(0)?.toLocaleUpperCase('vi') || 'N'

  useEffect(() => {
    let active = true
    api.get('/shipper/profile')
      .then(response => { if (active) setProfile(response.data.data) })
      .catch(requestError => {
        if (active) setError(requestError.response?.data?.message || 'Không tải được hồ sơ nhân viên')
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const fullName = profile?.full_name || user?.full_name || 'Nhân viên vận chuyển'
  const email = profile?.email || user?.email || '—'
  const statusActive = (profile?.status || user?.status) === 'active'

  return <div className="page-stack shipper-profile-page">
    <div className="page-heading">
      <div>
        <Typography.Title level={2}>Thông tin tài khoản</Typography.Title>
        <Typography.Text type="secondary">Thông tin cá nhân, khu vực và phương tiện được quản trị viên lưu trong hệ thống.</Typography.Text>
      </div>
      <Button onClick={() => navigate('/delivery')}>Quay lại danh sách đơn</Button>
    </div>

    <Card bordered={false} className="shipper-profile-hero">
      <div className="shipper-profile-identity">
        <Avatar size={76} className="shipper-profile-avatar">{firstLetter}</Avatar>
        <div>
          <span className="eyebrow">HỒ SƠ NHÂN VIÊN</span>
          <Typography.Title level={3}>{fullName}</Typography.Title>
          <Space wrap>
            <Tag color="blue" icon={<CarOutlined />}>Nhân viên vận chuyển</Tag>
            <Tag color={statusActive ? 'success' : 'default'}>{statusActive ? 'Đang hoạt động' : 'Đã khóa'}</Tag>
          </Space>
        </div>
      </div>
      <Typography.Text type="secondary">Tài khoản được quản trị viên cấp và quản lý trong hệ thống.</Typography.Text>
    </Card>

    {error && <Alert type="warning" showIcon message={error} />}
    {loading ? <div className="loading-panel"><Spin size="large" /></div> : <Row gutter={[16, 16]}>
      <Col xs={24} xl={16}>
        <Card bordered={false} className="content-card" title="Thông tin cá nhân">
          <Descriptions column={{ xs: 1, sm: 2 }}>
            <Descriptions.Item label={<><UserOutlined /> Họ và tên</>}>{fullName}</Descriptions.Item>
            <Descriptions.Item label={<><MailOutlined /> Email đăng nhập</>}>{email}</Descriptions.Item>
            <Descriptions.Item label={<><PhoneOutlined /> Số điện thoại</>}>{profile?.phone || user?.phone || 'Chưa cập nhật'}</Descriptions.Item>
            <Descriptions.Item label="Địa chỉ">{profile?.address || user?.address || 'Chưa cập nhật'}</Descriptions.Item>
            <Descriptions.Item label="Khu vực phụ trách">{profile?.area || 'Chưa phân khu vực'}</Descriptions.Item>
            <Descriptions.Item label="Biển số phương tiện">{profile?.vehicle_plate || 'Chưa cập nhật'}</Descriptions.Item>
            <Descriptions.Item label="Vai trò"><Tag color="blue">Nhân viên vận chuyển</Tag></Descriptions.Item>
            <Descriptions.Item label="Trạng thái"><Tag color={statusActive ? 'success' : 'default'}>{statusActive ? 'Đang hoạt động' : 'Đã khóa'}</Tag></Descriptions.Item>
            <Descriptions.Item label="Ghi chú" span={2}>{profile?.notes || 'Không có ghi chú'}</Descriptions.Item>
          </Descriptions>
        </Card>
      </Col>
      <Col xs={24} xl={8}>
        <Card bordered={false} className="content-card shipper-profile-note" title="Lưu ý tài khoản">
          <ul>
            <li>Chỉ xem và xử lý các vận đơn được phân công cho tài khoản này.</li>
            <li>Không chia sẻ mật khẩu đăng nhập cho người khác.</li>
            <li>Liên hệ quản trị viên nếu cần cập nhật thông tin cá nhân, khu vực hoặc phương tiện.</li>
          </ul>
          <Button danger icon={<LogoutOutlined />} block onClick={logout}>Đăng xuất</Button>
        </Card>
      </Col>
    </Row>}
  </div>
}
