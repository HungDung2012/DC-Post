import { useEffect, useState } from 'react'
import { Alert, Button, Card, Col, Row, Spin, Statistic, Typography } from 'antd'
import {
  UserOutlined, TeamOutlined, CarOutlined, LockOutlined, ReloadOutlined,
  EnvironmentOutlined, ArrowRightOutlined, SafetyCertificateOutlined, SettingOutlined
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
    } finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [])

  const cards = data ? [
    { title: 'Tài khoản', note: 'Trong hệ thống', value: data.users, icon: <UserOutlined />, tone: 'blue', index: '01' },
    { title: 'Nhân viên vận chuyển', note: 'Hồ sơ đã tạo', value: data.shippers, icon: <CarOutlined />, tone: 'orange', index: '02' },
    { title: 'Đang hoạt động', note: 'Shipper hiện tại', value: data.active_shippers, icon: <TeamOutlined />, tone: 'green', index: '03' },
    { title: 'Tài khoản bị khóa', note: 'Cần kiểm tra', value: data.inactive_accounts, icon: <LockOutlined />, tone: 'red', index: '04' }
  ] : []

  return <div className="page-stack dashboard-page">
    <div className="page-heading dashboard-heading">
      <div><span className="section-kicker">TỔNG QUAN HỆ THỐNG</span><Typography.Title level={2}>Bảng điều khiển</Typography.Title><Typography.Text type="secondary">Theo dõi nhanh tình hình tài khoản và nhân viên vận chuyển.</Typography.Text></div>
      <Button className="refresh-button" icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>Làm mới dữ liệu</Button>
    </div>

    <section className="dashboard-hero">
      <div className="dashboard-hero-copy">
        <span className="dashboard-hero-kicker"><span /> KHÔNG GIAN QUẢN TRỊ</span>
        <h2>Xin chào, {user?.full_name || 'Quản trị viên'}!</h2>
        <p>Mọi thông tin nhân sự và tài khoản vận chuyển được quản lý tại một nơi.</p>
        <div className="dashboard-hero-actions">
          <Link to="/shippers"><Button type="primary" size="large">Quản lý nhân viên <ArrowRightOutlined /></Button></Link>
          <Link to="/tracking" className="dashboard-text-link">Mở bản đồ GPS <EnvironmentOutlined /></Link>
        </div>
      </div>
      <div className="dashboard-hero-art" aria-hidden="true">
        <div className="hero-art-circle hero-art-circle-one" /><div className="hero-art-circle hero-art-circle-two" />
        <div className="hero-route"><span /><i /><b /></div>
        <div className="hero-art-card"><div className="hero-art-card-top"><span className="hero-art-mini-icon"><CarOutlined /></span><span className="hero-live-dot" /></div><strong>SHIPMENT</strong><small>Quản lý vận đơn</small><div className="hero-art-progress"><i /></div></div>
        <div className="hero-art-pin"><EnvironmentOutlined /></div>
      </div>
      <div className="dashboard-hero-watermark">PTIT</div>
    </section>

    {error && <Alert type="error" showIcon message={error} />}
    <div className="section-heading-row"><div><span className="section-kicker">SỐ LIỆU HIỆN TẠI</span><h3>Thông tin tổng hợp</h3></div><span className="section-side-note">Cập nhật từ cơ sở dữ liệu</span></div>
    {loading && !data ? <div className="loading-panel"><Spin size="large" /></div> : data && <Row gutter={[18, 18]} className="dashboard-stats">
      {cards.map(card => <Col xs={12} xl={6} key={card.title}>
        <Card className={`stat-card stat-card-${card.tone}`} bordered={false}>
          <div className="stat-card-head"><span className="stat-index">{card.index}</span><span className="stat-icon"><span>{card.icon}</span></span></div>
          <Statistic title={card.title} value={card.value} />
          <div className="stat-card-foot"><span>{card.note}</span><span className="stat-foot-line" /></div>
        </Card>
      </Col>)}
    </Row>}

    <div className="section-heading-row quick-section-heading"><div><span className="section-kicker">LỐI TẮT</span><h3>Truy cập nhanh</h3></div><span className="section-side-note">Các chức năng thường dùng</span></div>
    <Row gutter={[18, 18]} className="quick-access-grid">
      <Col xs={24} md={8}><Link to="/shippers" className="quick-access-link"><Card className="quick-access-card quick-access-red" bordered={false}><div className="quick-access-icon"><CarOutlined /></div><div className="quick-access-copy"><strong>Nhân viên vận chuyển</strong><span>Tạo mới, chỉnh sửa hồ sơ và quản lý trạng thái.</span><b>Đi đến chức năng <ArrowRightOutlined /></b></div><span className="quick-access-number">01</span></Card></Link></Col>
      <Col xs={24} md={8}><Link to="/users" className="quick-access-link"><Card className="quick-access-card quick-access-blue" bordered={false}><div className="quick-access-icon"><SettingOutlined /></div><div className="quick-access-copy"><strong>Tài khoản hệ thống</strong><span>Quản lý email đăng nhập, mật khẩu và vai trò.</span><b>Đi đến chức năng <ArrowRightOutlined /></b></div><span className="quick-access-number">02</span></Card></Link></Col>
      <Col xs={24} md={8}><Link to="/tracking" className="quick-access-link"><Card className="quick-access-card quick-access-green" bordered={false}><div className="quick-access-icon"><EnvironmentOutlined /></div><div className="quick-access-copy"><strong>Theo dõi GPS</strong><span>Quan sát vị trí nhân viên trên bản đồ trực tuyến.</span><b>Đi đến chức năng <ArrowRightOutlined /></b></div><span className="quick-access-number">03</span></Card></Link></Col>
    </Row>

    <div className="dashboard-bottom-note"><div className="dashboard-bottom-icon"><SafetyCertificateOutlined /></div><div><strong>Phân quyền rõ ràng, dữ liệu tập trung</strong><span>Admin quản lý tài khoản và hồ sơ nhân viên; Shipper chỉ truy cập thông tin cá nhân, đơn hàng được phân công và chức năng GPS.</span></div></div>
  </div>
}
