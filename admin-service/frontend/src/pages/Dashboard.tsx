import { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Card, Col, Progress, Row, Spin, Statistic, Typography } from 'antd'
import {
  ArrowRightOutlined,
  CarOutlined,
  EnvironmentOutlined,
  LockOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'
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

  const activeRate = useMemo(() => {
    if (!data?.shippers) return 0
    return Math.min(100, Math.round((data.active_shippers / data.shippers) * 100))
  }, [data])

  const cards = data ? [
    { title: 'Tài khoản hệ thống', value: data.users, icon: <UserOutlined />, tone: 'blue', note: 'Tài khoản trong phạm vi quản lý' },
    { title: 'Nhân viên vận chuyển', value: data.shippers, icon: <CarOutlined />, tone: 'violet', note: 'Hồ sơ Shipper đã tạo' },
    { title: 'Đang hoạt động', value: data.active_shippers, icon: <TeamOutlined />, tone: 'green', note: 'Shipper có trạng thái hoạt động' },
    { title: 'Tài khoản bị khóa', value: data.inactive_accounts, icon: <LockOutlined />, tone: 'amber', note: 'Tài khoản hiện không hoạt động' },
  ] : []

  const today = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }).format(new Date())

  return (
    <div className="page-stack dashboard-page">
      <div className="page-heading dashboard-page-heading">
        <div>
          <span className="section-kicker">SHIPFLOW · TRUNG TÂM ĐIỀU HÀNH</span>
          <Typography.Title level={2}>Tổng quan quản trị</Typography.Title>
          <Typography.Text type="secondary">Xin chào {user?.full_name || 'Quản trị viên'}, đây là bức tranh tổng thể về nhân sự vận chuyển của bạn.</Typography.Text>
        </div>
        <div className="dashboard-heading-actions">
          <span className="date-chip">{today}</span>
          <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>Làm mới</Button>
        </div>
      </div>

      <section className="dashboard-hero">
        <div className="dashboard-hero-copy">
          <span className="dashboard-hero-eyebrow"><i /> SHIPFLOW · ĐỒNG HÀNH CÙNG BẠN</span>
          <h1>Gửi trọn niềm tin.<br /><span>Quản lý mỗi hành trình.</span></h1>
          <p>Quản lý đội ngũ vận chuyển, tài khoản và quyền truy cập trên một không gian điều hành thống nhất.</p>
          <div className="dashboard-hero-actions">
            <Link to="/shippers"><Button type="primary" size="large">Quản lý nhân viên <ArrowRightOutlined /></Button></Link>
            <Link to="/tracking"><Button size="large" className="hero-secondary-button"><EnvironmentOutlined /> Theo dõi GPS</Button></Link>
          </div>
          <div className="dashboard-hero-footnote"><SafetyCertificateOutlined /> Dữ liệu được bảo vệ theo vai trò truy cập</div>
        </div>
        <div className="dashboard-hero-photo" aria-hidden="true" />
        <div className="dashboard-hero-floating">
          <span className="floating-icon"><CarOutlined /></span>
          <span><strong>Vận hành nhân sự</strong><small>Thông tin trong tầm tay</small></span>
          <i />
        </div>
      </section>

      {error && <Alert type="error" showIcon message={error} />}

      <div className="section-heading-row">
        <div><span className="section-kicker">TỔNG HỢP DỮ LIỆU</span><Typography.Title level={4}>Chỉ số nhân sự</Typography.Title></div>
        <span className="live-data-label"><span /> Số liệu từ hệ thống</span>
      </div>

      {loading && !data ? <div className="loading-panel"><Spin size="large" /></div> : data && (
        <Row gutter={[18, 18]} className="dashboard-stat-grid">
          {cards.map(card => (
            <Col xs={24} sm={12} xl={6} key={card.title}>
              <Card bordered={false} className={`stat-card stat-card-${card.tone}`}>
                <div className="stat-card-top"><span className="stat-card-icon">{card.icon}</span><span className="stat-card-more">SHIPFLOW</span></div>
                <Statistic title={card.title} value={card.value} />
                <div className="stat-card-note">{card.note}</div>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      <Row gutter={[18, 18]}>
        <Col xs={24} xl={9}>
          <Card bordered={false} className="content-card workforce-card">
            <div className="card-heading-inline"><div><span className="section-kicker">TÌNH TRẠNG ĐỘI NGŨ</span><Typography.Title level={4}>Shipper hoạt động</Typography.Title></div><span className="workforce-icon"><TeamOutlined /></span></div>
            {loading && !data ? <Spin /> : <div className="workforce-progress-row">
              <Progress type="circle" percent={activeRate} size={118} strokeWidth={10} trailColor="#E8EEF8" strokeColor={{ '0%': '#2563EB', '100%': '#60A5FA' }} />
              <div className="workforce-progress-copy"><strong>{data?.active_shippers ?? 0}<small> / {data?.shippers ?? 0}</small></strong><span>Nhân viên đang hoạt động</span><em>{activeRate}% tổng hồ sơ Shipper</em></div>
            </div>}
            <div className="workforce-footer"><span><i className="legend-dot legend-active" /> Đang hoạt động</span><strong>{data?.active_shippers ?? '—'}</strong></div>
            <div className="workforce-footer"><span><i className="legend-dot legend-inactive" /> Tạm ngưng / bị khóa</span><strong>{data ? Math.max(0, data.shippers - data.active_shippers) : '—'}</strong></div>
          </Card>
        </Col>
        <Col xs={24} xl={15}>
          <Card bordered={false} className="content-card quick-access-card">
            <div className="card-heading-inline"><div><span className="section-kicker">TRUY CẬP NHANH</span><Typography.Title level={4}>Công cụ quản trị</Typography.Title></div><span className="quick-access-caption">Tập trung vào nhân sự & Shipper</span></div>
            <div className="quick-access-grid">
              <Link to="/shippers" className="quick-access-item"><span className="quick-access-icon quick-blue"><CarOutlined /></span><span><strong>Nhân viên vận chuyển</strong><small>Hồ sơ, khu vực và phương tiện</small></span><ArrowRightOutlined className="quick-arrow" /></Link>
              <Link to="/users" className="quick-access-item"><span className="quick-access-icon quick-violet"><UserOutlined /></span><span><strong>Tài khoản người dùng</strong><small>Thông tin và trạng thái truy cập</small></span><ArrowRightOutlined className="quick-arrow" /></Link>
              <Link to="/roles" className="quick-access-item"><span className="quick-access-icon quick-green"><SafetyCertificateOutlined /></span><span><strong>Vai trò & phân quyền</strong><small>Quản trị viên và Shipper</small></span><ArrowRightOutlined className="quick-arrow" /></Link>
              <Link to="/tracking" className="quick-access-item"><span className="quick-access-icon quick-cyan"><EnvironmentOutlined /></span><span><strong>Theo dõi vị trí GPS</strong><small>Cập nhật trực tiếp qua WebSocket</small></span><ArrowRightOutlined className="quick-arrow" /></Link>
            </div>
          </Card>
        </Col>
      </Row>

      <div className="dashboard-scope-note"><SafetyCertificateOutlined /><span><strong>Phạm vi ShipFlow Admin</strong> · Quản lý nhân viên vận chuyển, tài khoản, vai trò và theo dõi vị trí Shipper. Nghiệp vụ quản lý Shop và kho không nằm trong phân hệ này.</span></div>
    </div>
  )
}
