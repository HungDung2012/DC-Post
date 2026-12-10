import { useEffect, useState } from 'react'
import { Alert, Button, Card, Form, Input, Select } from 'antd'
import { useSearchParams } from 'react-router-dom'
import api from '../api/client'

type Shipper = { user_id: number; full_name: string; status: string }

export default function ParcelAssignment() {
  const [search] = useSearchParams()
  const [shippers, setShippers] = useState<Shipper[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState<{ type: 'error' | 'success'; text: string }>()
  useEffect(() => {
    const controller = new AbortController()
    api.get('/admin/shippers', { signal: controller.signal })
      .then(response => setShippers((response.data.data as Shipper[]).filter(shipper => shipper.status === 'active')))
      .catch(() => { if (!controller.signal.aborted) setNotice({ type: 'error', text: 'Không tải được danh sách Shipper.' }) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [])
  const assign = async ({ tracking_code, shipper_user_id }: { tracking_code: string; shipper_user_id: number }) => {
    setSaving(true)
    setNotice(undefined)
    try {
      await api.put(`/admin/shipments/${encodeURIComponent(tracking_code.trim())}/shipper`, { shipper_user_id })
      setNotice({ type: 'success', text: 'Đã phân công Shipper cho kiện hàng.' })
    } catch (error: any) {
      const status = error.response?.status
      setNotice({ type: 'error', text: status === 404 ? 'Không tìm thấy mã kiện hàng.' : status === 409 ? 'Không thể phân công kiện hàng ở trạng thái hiện tại.' : status === 400 ? 'Shipper không còn hoạt động hoặc thông tin chưa hợp lệ.' : 'Chưa thể phân công. Vui lòng thử lại.' })
    } finally { setSaving(false) }
  }
  return <Card title="Phân công kiện hàng Customer">
    {notice && <Alert style={{ marginBottom: 12 }} showIcon type={notice.type} message={notice.text} />}
    <Form layout="inline" initialValues={{ tracking_code: search.get('code') ?? '' }} onFinish={assign}>
      <Form.Item name="tracking_code" label="Mã kiện hàng" rules={[{ required: true, whitespace: true, max: 100 }]}>
        <Input maxLength={100} placeholder="Mã vận đơn Customer" />
      </Form.Item>
      <Form.Item name="shipper_user_id" label="Shipper" rules={[{ required: true }]}>
        <Select style={{ minWidth: 230 }} loading={loading} showSearch optionFilterProp="label" options={shippers.map(shipper => ({ value: shipper.user_id, label: `${shipper.full_name} (${shipper.user_id})` }))} />
      </Form.Item>
      <Form.Item><Button type="primary" htmlType="submit" loading={saving} disabled={loading}>Phân công</Button></Form.Item>
    </Form>
  </Card>
}
