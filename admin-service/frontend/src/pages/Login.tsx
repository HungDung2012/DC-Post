import { Button, Card, Form, Input, Typography, message } from 'antd'
import { LockOutlined, MailOutlined, ContainerOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useState } from 'react'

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
    <div className="login-page">
      <div className="login-brand">
        <div className="brand-mark"><ContainerOutlined /></div>
        <div><div className="brand-subtitle">SHIPMENT MANAGEMENT</div><div className="brand-title">Hệ thống Quản lý Vận đơn</div></div>
      </div>
      <Card className="login-card" bordered={false}>
        <div className="login-logo"><ContainerOutlined /></div>
        <Typography.Title level={2} className="login-title">Đăng nhập hệ thống</Typography.Title>
        <Typography.Paragraph type="secondary">Nhập tài khoản được cấp để sử dụng chức năng phù hợp với vai trò của bạn.</Typography.Paragraph>
        <Form form={form} layout="vertical" onFinish={submit} size="large">
          <Form.Item label="Email" name="email" rules={[{ required: true, message: 'Vui lòng nhập email' }, { type: 'email', message: 'Email không hợp lệ' }]}>
            <Input prefix={<MailOutlined />} placeholder="Nhập email" />
          </Form.Item>
          <Form.Item label="Mật khẩu" name="password" rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }]}>
            <Input.Password prefix={<LockOutlined />} placeholder="Nhập mật khẩu" />
          </Form.Item>
          <Button type="primary" htmlType="submit" loading={busy} block className="login-submit">Đăng nhập</Button>
        </Form>
        <div className="login-hint">Dành cho quản trị viên và nhân viên vận chuyển.</div>
      </Card>
      <div className="login-copyright">Hệ thống quản lý vận đơn</div>
    </div>
  )
}
