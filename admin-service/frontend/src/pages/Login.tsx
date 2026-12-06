import { useState } from 'react'
import { Button, Card, Form, Input, Typography, message } from 'antd'
import {
  LockOutlined,
  MailOutlined,
  ContainerOutlined,
  TruckOutlined,
  InboxOutlined,
  EnvironmentOutlined,
  SafetyCertificateOutlined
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
      message.error(
        error.response?.data?.message ||
        error.message ||
        'Không thể đăng nhập. Vui lòng kiểm tra thông tin.'
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-page">
      <div className="login-backdrop" aria-hidden="true" />
      <div className="login-watermark" aria-hidden="true" />
      <div className="login-orbit login-orbit-one" aria-hidden="true" />
      <div className="login-orbit login-orbit-two" aria-hidden="true" />
      <div className="login-decor login-decor-truck" aria-hidden="true"><TruckOutlined /></div>
      <div className="login-decor login-decor-box" aria-hidden="true"><InboxOutlined /></div>
      <div className="login-decor login-decor-pin" aria-hidden="true"><EnvironmentOutlined /></div>

      <header className="login-topbar">
        <div className="login-brand">
          <div className="login-brand-emblem">
            <img src="/ptit-logo-transparent.png" alt="Logo PTIT" />
          </div>
          <div className="login-brand-copy">
            <div className="login-brand-subtitle">PTIT · SHIPMENT MANAGEMENT</div>
            <div className="login-brand-title">Hệ thống Quản lý Vận đơn</div>
          </div>
        </div>
        <div className="login-topbar-note">
          <SafetyCertificateOutlined /> CỔNG THÔNG TIN NỘI BỘ
        </div>
      </header>

      <main className="login-main">
        <section className="login-story">
          <div className="login-eyebrow"><span /> NỀN TẢNG QUẢN LÝ GIAO NHẬN</div>
          <h1>Hệ thống Quản lý <span>Vận đơn</span></h1>
          <p className="login-story-description">
            Quản lý tài khoản, hồ sơ nhân viên vận chuyển và theo dõi tiến trình giao hàng
            trên một nền tảng thống nhất, trực quan và an toàn.
          </p>

          <div className="login-feature-list">
            <div className="login-feature-item">
              <span className="login-feature-icon"><TruckOutlined /></span>
              <span><strong>Nhân viên vận chuyển</strong><small>Hồ sơ, phương tiện và trạng thái hoạt động</small></span>
            </div>
            <div className="login-feature-item">
              <span className="login-feature-icon"><InboxOutlined /></span>
              <span><strong>Theo dõi giao nhận</strong><small>Đơn được phân công và tiến trình giao hàng</small></span>
            </div>
            <div className="login-feature-item">
              <span className="login-feature-icon"><SafetyCertificateOutlined /></span>
              <span><strong>Phân quyền truy cập</strong><small>Tách biệt chức năng Quản trị viên và Shipper</small></span>
            </div>
          </div>

          <div className="login-campus-caption">
            <span className="login-campus-line" />
            <span>HỌC VIỆN CÔNG NGHỆ BƯU CHÍNH VIỄN THÔNG</span>
          </div>
        </section>

        <Card className="login-card" bordered={false}>
          <div className="login-card-heading">
            <div className="login-card-icon"><ContainerOutlined /></div>
            <div className="login-card-kicker">PTIT SHIPMENT PORTAL</div>
            <Typography.Title level={2} className="login-title">Đăng nhập hệ thống</Typography.Title>
            <Typography.Paragraph className="login-description">
              Vui lòng sử dụng tài khoản được cấp để tiếp tục.
            </Typography.Paragraph>
          </div>

          <Form form={form} layout="vertical" onFinish={submit} size="large" requiredMark={false}>
            <Form.Item
              label="Địa chỉ Email"
              name="email"
              rules={[
                { required: true, message: 'Vui lòng nhập email' },
                { type: 'email', message: 'Email không hợp lệ' }
              ]}
            >
              <Input prefix={<MailOutlined />} placeholder="ten@gmail.com" autoComplete="username" />
            </Form.Item>

            <Form.Item
              label="Mật khẩu"
              name="password"
              rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }]}
            >
              <Input.Password prefix={<LockOutlined />} placeholder="Nhập mật khẩu" autoComplete="current-password" />
            </Form.Item>

            <Button type="primary" htmlType="submit" loading={busy} block className="login-submit">
              Đăng nhập
            </Button>
          </Form>

          <div className="login-card-footer">
            <SafetyCertificateOutlined />
            <span>Dành cho Quản trị viên và Nhân viên vận chuyển</span>
          </div>
        </Card>
      </main>

      <footer className="login-footer">
        <span>© {new Date().getFullYear()} PTIT</span>
        <span className="login-footer-dot" />
        <span>Hệ thống Quản lý Vận đơn</span>
      </footer>
    </div>
  )
}
