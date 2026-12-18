import { useEffect, useState } from 'react'
import { Alert, Button, Card, Descriptions, Form, Input, Spin, Tag, Typography, message } from 'antd'
import { SaveOutlined, ReloadOutlined } from '@ant-design/icons'
import api from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { PHONE_PATTERN } from './accountRules'

type Profile = {
  shipper_id: number; user_id: number; full_name: string; email: string; phone: string
  address: string; area: string; vehicle_plate: string; identity_number: string; notes: string; status: string
}

export default function ShipperProfile() {
  const { refreshUser } = useAuth()
  const [form] = Form.useForm<Profile>()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    try {
      const response = await api.get('/shipper/profile')
      const data = response.data.data as Profile
      setProfile(data)
      form.setFieldsValue(data)
      setError('')
    } catch (requestError: any) {
      setError(requestError.response?.data?.message || 'Không tải được hồ sơ cá nhân')
    } finally { setLoading(false) }
  }

  useEffect(() => { void load() }, [])

  const save = async (values: Profile) => {
    setSaving(true)
    try {
      const response = await api.put('/shipper/profile', {
        full_name: values.full_name, phone: values.phone, address: values.address,
        area: values.area, vehicle_plate: values.vehicle_plate, identity_number: values.identity_number, notes: values.notes,
      })
      setProfile(response.data.data)
      form.setFieldsValue(response.data.data)
      await refreshUser()
      message.success('Đã cập nhật hồ sơ cá nhân')
    } catch (requestError: any) {
      message.error(requestError.response?.data?.message || 'Không thể cập nhật hồ sơ')
    } finally { setSaving(false) }
  }

  return <div className="page-stack">
    <div className="page-heading">
      <div><Typography.Title level={2}>Hồ sơ cá nhân</Typography.Title><Typography.Text type="secondary">Xem và cập nhật thông tin liên hệ, khu vực và phương tiện của bạn.</Typography.Text></div>
      <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>Tải lại</Button>
    </div>
    {error && <Alert type="error" showIcon message={error} />}
    {loading ? <div className="loading-panel"><Spin size="large" /></div> : profile && <>
      <Card bordered={false} className="content-card">
        <Descriptions column={{ xs: 1, sm: 2 }}>
          <Descriptions.Item label="Mã nhân viên">SH-{profile.shipper_id}</Descriptions.Item>
          <Descriptions.Item label="Email đăng nhập">{profile.email || '—'}</Descriptions.Item>
          <Descriptions.Item label="Trạng thái"><Tag color={profile.status === 'active' ? 'success' : 'default'}>{profile.status === 'active' ? 'Đang hoạt động' : 'Đã khóa'}</Tag></Descriptions.Item>
          <Descriptions.Item label="Vai trò"><Tag color="blue">Nhân viên vận chuyển</Tag></Descriptions.Item>
        </Descriptions>
      </Card>
      <Card bordered={false} className="content-card" title="Thông tin có thể cập nhật">
        <Form form={form} layout="vertical" onFinish={save}>
          <div className="form-grid">
            <Form.Item name="full_name" label="Họ và tên" rules={[{ required: true, whitespace: true, message: 'Vui lòng nhập họ tên' }, { max: 255, message: 'Tối đa 255 ký tự' }]}><Input maxLength={255} /></Form.Item>
            <Form.Item name="phone" label="Số điện thoại" rules={[{
              pattern: PHONE_PATTERN, transform: (value?: string) => value?.trim(),
              message: 'Số điện thoại chỉ gồm 9 đến 15 chữ số',
            }]}><Input /></Form.Item>
            <Form.Item name="address" label="Địa chỉ"><Input maxLength={500} /></Form.Item>
            <Form.Item name="area" label="Khu vực phụ trách"><Input maxLength={255} /></Form.Item>
            <Form.Item name="vehicle_plate" label="Phương tiện / biển số"><Input maxLength={50} /></Form.Item>
            <Form.Item name="identity_number" label="Số CCCD/CMND" rules={[{ max: 20, message: 'Tối đa 20 ký tự' }]}><Input maxLength={20} /></Form.Item>
            <Form.Item name="notes" label="Ghi chú" className="form-span"><Input.TextArea rows={3} maxLength={2000} showCount /></Form.Item>
          </div>
          <div className="form-actions"><Button type="primary" htmlType="submit" icon={<SaveOutlined />} loading={saving}>Lưu thay đổi</Button></div>
        </Form>
      </Card>
    </>}
  </div>
}
