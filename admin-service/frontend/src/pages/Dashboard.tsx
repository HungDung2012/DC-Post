import { useEffect, useState } from 'react'
import { Alert, Button, Card, Col, Row, Spin, Statistic, Tag, Typography } from 'antd'
import { UserOutlined, TeamOutlined, CarOutlined, LockOutlined, ReloadOutlined, EnvironmentOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import api from '../api/client'

type Summary = { users: number; shippers: number; active_shippers: number; inactive_accounts: number }

export default function Dashboard() {
  const { user } = useAuth()
  const [data, setData] = useState<Summary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const response = await api.get('/admin/dashboard/summary')
      setData(response.data.data)
      setError('')
    } catch (requestError: any) {
      setError(requestError.response?.data?.message || 'Không tải được dữ liệu tổng quan')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  const cards = data ? [
    { title: 'Tài khoản trong phạm vi quản lý', value: data.users, icon: <UserOutlined />, color: '#2563eb', bg: '#eff6ff' },
    { title: 'Hồ sơ nhân viên vận chuyển', value: data.shippers, icon: <CarOutlined />, color: '#ea580c', bg: '#fff7ed' },
    { title: 'Shipper đang hoạt động', value: data.active_shippers, icon: <TeamOutlined />, color: '#16a34a', bg: '#f0fdf4' },
    { title: 'Tài khoản bị khóa', value: data.inactive_accounts, icon: <LockOutlined />, color: '#dc2626', bg: '#fef2f2' },
  ] : []

  return <div className="page-stack">
    <div className="page-heading">
      <div><Typography.Title level={2}>Tổng quan quản trị</Typography.Title><Typography.Text type="secondary">Quản lý tài khoản và nhân viên vận chuyển</Typography.Text></div>
      <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>Làm mới</Button>
    </div>
    <div className="welcome-banner">
      <div><div className="eyebrow">KHÔNG GIAN QUẢN TRỊ</div><h2>Xin chào, {user?.full_name || 'Đinh Viết Chiến'}</h2><p>Quản trị viên · Theo dõi tài khoản, hồ sơ nhân viên và quyền truy cập Shipper.</p></div>
      <Link to="/shippers"><Button type="primary" size="large">Quản lý nhân viên</Button></Link>
    </div>
    {error && <Alert type="error" showIcon message={error} />}
    {loading && !data ? <div className="loading-panel"><Spin size="large" /></div> : data && <Row gutter={[16, 16]}>
      {cards.map(card => <Col xs={24} sm={12} xl={6} key={card.title}>
        <Card className="stat-card" bordered={false}>
          <div className="stat-top"><span>{card.title}</span><span className="stat-icon" style={{ color: card.color, background: card.bg }}>{card.icon}</span></div>
          <Statistic value={card.value} />
          <Typography.Text type="secondary" className="stat-caption">Số liệu hiện tại</Typography.Text>
        </Card>
      </Col>)}
    </Row>}
    <Row gutter={[16, 16]}>
      <Col xs={24} md={8}><Card className="content-card" title="Quản lý nhân viên"><Typography.Paragraph type="secondary">Tạo tài khoản, cập nhật hồ sơ, khu vực phụ trách, phương tiện và trạng thái hoạt động của Shipper.</Typography.Paragraph><Link to="/shippers"><Button type="primary">Mở quản lý nhân viên</Button></Link></Card></Col>
      <Col xs={24} md={8}><Card className="content-card" title="Quản lý quyền truy cập"><Typography.Paragraph type="secondary">Kiểm tra hai vai trò được sử dụng trong phạm vi hệ thống: Quản trị viên và Nhân viên vận chuyển.</Typography.Paragraph><Link to="/roles"><Button> Xem phân quyền </Button></Link></Card></Col>
      <Col xs={24} md={8}><Card className="content-card" title="Theo dõi GPS thời gian thực"><Typography.Paragraph type="secondary">Quan sát vị trí Shipper trên bản đồ, nhận tọa độ mới qua Kafka và WebSocket.</Typography.Paragraph><Link to="/tracking"><Button icon={<EnvironmentOutlined />} type="primary">Mở bản đồ theo dõi</Button></Link></Card></Col>
    </Row>
    <div className="scope-note"><Tag color="blue">Phạm vi Admin</Tag> Không bao gồm quản lý Shop, kho, tiếp nhận/điều phối vận đơn và báo cáo vận hành.</div>
  </div>
}
