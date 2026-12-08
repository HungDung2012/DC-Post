import { useState } from 'react'
import { Button, Card, Form, Input, Typography, message } from 'antd'
import {
  LockOutlined,
  MailOutlined,
  ArrowRightOutlined,
  EnvironmentOutlined,
  TruckOutlined,
  ContainerOutlined
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [form] = Form.useForm()
  const [busy, setBusy] = useState(false)

  const submit = async (values: { email: string; password: string }) => {
    setBusy(true)
    try {
      const user = await login(values.email, values.password)
      message.success('Đăng nhập thành công')
      const isAdmin = user.roles.some(role => role.role_name === 'Admin')
      navigate(isAdmin ? '/' : '/delivery', { replace: true })
    } catch (error: any) {
      message.error(error.response?.data?.message || error.message || 'Không thể đăng nhập. Vui lòng kiểm tra thông tin.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login-page">
      <div className="login-bg-shape login-bg-shape-one" aria-hidden="true" />
      <div className="login-bg-shape login-bg-shape-two" aria-hidden="true" />
      <div className="login-bg-grid" aria-hidden="true" />

      <header className="login-topbar">
        <div className="login-brand">
          <div className="login-brand-emblem"><img src="/ptit-logo-transparent.png" alt="Logo PTIT" /></div>
          <div className="login-brand-copy">
            <span className="login-brand-subtitle">HỌC VIỆN CÔNG NGHỆ BƯU CHÍNH VIỄN THÔNG</span>
            <strong className="login-brand-title">Hệ thống Quản lý Vận đơn</strong>
          </div>
        </div>
        <div className="login-topbar-label"><span className="login-status-dot" /> CỔNG THÔNG TIN NỘI BỘ</div>
      </header>

      <section className="login-main">
        <div className="login-visual-column">
          <div className="login-campus-card">
            <img className="login-campus-image" src="/ptit-campus-gate.webp" alt="Cổng Học viện Công nghệ Bưu chính Viễn thông" />
            <div className="login-campus-shade" />
            <div className="login-campus-topline"><span className="campus-tag">PTIT</span><span className="campus-year">HỌC TẬP · CÔNG NGHỆ · KẾT NỐI</span></div>
            <div className="login-campus-caption">
              <span className="caption-kicker">HỌC VIỆN CÔNG NGHỆ BƯU CHÍNH VIỄN THÔNG</span>
              <h1>Hệ thống<br /><em>Quản lý Vận đơn</em></h1>
              <p>Nền tảng quản lý nhân viên vận chuyển và theo dõi giao hàng.</p>
            </div>
            <div className="login-route-line" aria-hidden="true"><span /><i /><b /></div>
            <div className="login-float-card login-float-card-one"><span className="float-icon"><TruckOutlined /></span><span><strong>Vận chuyển</strong><small>Quản lý nhân viên</small></span></div>
            <div className="login-float-card login-float-card-two"><span className="float-icon"><EnvironmentOutlined /></span><span><strong>Theo dõi vị trí</strong><small>Cập nhật GPS</small></span></div>
          </div>
          <div className="login-visual-foot"><span>PTIT · SHIPMENT MANAGEMENT</span><span>01 / CỔNG ĐĂNG NHẬP</span></div>
        </div>

        <Card className="login-card" bordered={false}>
          <div className="login-card-top">
            <div className="login-card-icon"><ContainerOutlined /></div>
            <span className="login-card-kicker">XIN CHÀO!</span>
            <Typography.Title level={2} className="login-title">Đăng nhập</Typography.Title>
            <Typography.Paragraph className="login-description">Nhập thông tin tài khoản để tiếp tục.</Typography.Paragraph>
          </div>

          <Form form={form} layout="vertical" onFinish={submit} size="large" requiredMark={false} className="login-form">
            <Form.Item label="Địa chỉ Email" name="email" rules={[
              { required: true, message: 'Vui lòng nhập email' },
              { type: 'email', message: 'Email không hợp lệ' },
              { pattern: /^[^\s@]+@gmail\.com$/i, message: 'Vui lòng sử dụng địa chỉ @gmail.com' }
            ]}>
              <Input prefix={<MailOutlined />} placeholder="ten@gmail.com" autoComplete="username" />
            </Form.Item>
            <Form.Item label="Mật khẩu" name="password" rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }]}>
              <Input.Password prefix={<LockOutlined />} placeholder="Nhập mật khẩu" autoComplete="current-password" />
            </Form.Item>
            <Button type="primary" htmlType="submit" loading={busy} block className="login-submit">
              <span>Đăng nhập</span><ArrowRightOutlined />
            </Button>
          </Form>

          <div className="login-card-bottom">
            <span className="login-bottom-rule" />
            <span>Dành cho Quản trị viên và Nhân viên vận chuyển</span>
          </div>
        </Card>
      </section>

      <footer className="login-footer"><span>© {new Date().getFullYear()} PTIT</span><span className="footer-separator" /> <span>Hệ thống Quản lý Vận đơn</span></footer>
    </main>
  )
}
