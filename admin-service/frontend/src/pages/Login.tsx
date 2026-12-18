import { useState } from 'react'
import { Button, Form, Input, Typography, message } from 'antd'
import { LockOutlined, MailOutlined, TruckOutlined, EnvironmentOutlined, SafetyCertificateOutlined, ArrowRightOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { getHomeRoute } from '../auth/roles'

function ShipFlowMark() {
  return <span className="shipflow-mark" aria-hidden="true"><i /><i /><i /></span>
}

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
      navigate(getHomeRoute(user), { replace: true })
    } catch (error: any) {
      message.error(
        error.response?.data?.message || error.message || 'Không thể đăng nhập. Vui lòng kiểm tra thông tin.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-visual-panel">
        <div className="login-visual-photo" aria-hidden="true" />
        <div className="login-visual-shade" aria-hidden="true" />
        <header className="login-brand-row">
          <div className="login-brand-lockup"><ShipFlowMark /><span>ship<span>flow</span></span></div>
          <span className="login-brand-caption">CỔNG QUẢN TRỊ VẬN CHUYỂN</span>
        </header>
        <div className="login-visual-content">
          <span className="login-eyebrow"><i /> SHIPFLOW · ĐỒNG HÀNH CÙNG BẠN</span>
          <Typography.Title>Gửi trọn niềm tin.<br /><span>Quản lý mỗi hành trình.</span></Typography.Title>
          <p>Không gian điều hành dành cho đội ngũ quản trị và nhân viên vận chuyển. Kết nối thông tin, đồng bộ hành trình và nâng cao trải nghiệm giao nhận.</p>
          <div className="login-feature-list">
            <div className="login-feature-item"><span><TruckOutlined /></span><div><strong>Quản lý nhân sự vận chuyển</strong><small>Hồ sơ, phương tiện và khu vực phụ trách</small></div></div>
            <div className="login-feature-item"><span><EnvironmentOutlined /></span><div><strong>Theo dõi hành trình trực tiếp</strong><small>Vị trí Shipper được cập nhật theo thời gian thực</small></div></div>
            <div className="login-feature-item"><span><SafetyCertificateOutlined /></span><div><strong>Phân quyền an toàn</strong><small>Không gian riêng cho quản trị viên, nhân viên kho và Shipper</small></div></div>
          </div>
        </div>
        <footer className="login-visual-footer"><span>© {new Date().getFullYear()} SHIPFLOW</span><span>Giao hàng đáng tin cậy, kết nối mọi miền Việt Nam</span></footer>
      </section>

      <section className="login-form-panel">
        <div className="login-form-shell">
          <div className="login-form-mobile-brand"><ShipFlowMark /><span>ship<span>flow</span></span></div>
          <div className="login-form-heading">
            <span className="login-form-kicker">CHÀO MỪNG BẠN QUAY TRỞ LẠI</span>
            <Typography.Title level={2}>Đăng nhập</Typography.Title>
            <Typography.Paragraph>Đăng nhập bằng tài khoản được cấp để tiếp tục sử dụng ShipFlow.</Typography.Paragraph>
          </div>

          <Form form={form} layout="vertical" onFinish={submit} size="large" requiredMark={false} className="shipflow-login-form">
            <Form.Item label="Địa chỉ email" name="email" rules={[{ required: true, message: 'Vui lòng nhập email' }, { type: 'email', message: 'Email không hợp lệ' }]}>
              <Input prefix={<MailOutlined />} placeholder="ten@gmail.com" autoComplete="username" />
            </Form.Item>

            <Form.Item
              label="Mật khẩu"
              name="password"
              rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }]}
            >
              <Input.Password prefix={<LockOutlined />} placeholder="Nhập mật khẩu" autoComplete="current-password" />
            </Form.Item>
            <Button type="primary" htmlType="submit" loading={busy} block className="login-submit">Đăng nhập hệ thống <ArrowRightOutlined /></Button>
          </Form>

          <div className="login-access-note"><SafetyCertificateOutlined /><span>Tài khoản được cấp bởi quản trị viên hệ thống.</span></div>
          <div className="login-role-pills"><span><i /> Quản trị viên</span><span><i /> Nhân viên kho</span><span><i /> Nhân viên vận chuyển</span></div>
          <div className="login-form-bottom">Bằng việc đăng nhập, bạn đồng ý tuân thủ quy định sử dụng hệ thống ShipFlow.</div>
        </div>
      </section>
    </main>
  )
}
