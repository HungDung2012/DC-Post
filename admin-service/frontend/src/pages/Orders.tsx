import { useEffect, useState, useCallback } from 'react'
import {
  Alert, Button, Card, Col, Descriptions, Drawer, Form, Input, InputNumber,
  Modal, Row, Select, Space, Table, Tag, Timeline, Typography, message
} from 'antd'
import { PlusOutlined, ReloadOutlined, EyeOutlined, UserSwitchOutlined } from '@ant-design/icons'
import api from '../api/client'
import { OrderFilters, useOptions, statusLabel, statusColor, transitions, money } from './orderShared'
import type { Filters } from './orderShared'

export default function Orders() {
  const options = useOptions()
  const [filters, setFilters] = useState<Filters>({})
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [total, setTotal] = useState(0)
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [detail, setDetail] = useState<any>(null)
  const [mode, setMode] = useState<'create' | 'dispatch' | 'status' | null>(null)
  const [saving, setSaving] = useState(false)
  const [form] = Form.useForm()

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await api.get('/admin/orders', { params: { ...filters, page, limit } })
      setRows(response.data.data || [])
      setTotal(response.data.pagination?.total || 0)
    } catch (requestError: any) {
      setError(requestError.response?.data?.message || 'Không tải được danh sách vận đơn')
    } finally {
      setLoading(false)
    }
  }, [filters, page, limit])

  useEffect(() => { void load() }, [load])

  const openDetail = async (id: number) => {
    try {
      const response = await api.get(`/admin/orders/${id}`)
      setDetail(response.data)
    } catch (requestError: any) {
      message.error(requestError.response?.data?.message || 'Không tải được vận đơn')
    }
  }

  const closeModal = () => {
    setMode(null)
    form.resetFields()
  }

  const openMode = (nextMode: 'create' | 'dispatch' | 'status') => {
    form.resetFields()
    if (nextMode === 'create') {
      form.setFieldsValue({ payment_method: 'COD', weight: 1, total_amount: 0, cod_amount: 0 })
    }
    if (nextMode === 'dispatch') {
      form.setFieldsValue({
        shipper_id: detail?.data?.shipment?.shipper_id ?? undefined,
        warehouse_id: detail?.data?.shipment?.current_warehouse_id ?? undefined
      })
    }
    setMode(nextMode)
  }

  // Ant Design Form handles validation and calls this function through onFinish.
  // The Modal's OK button calls form.submit(), so the same path is used every time.
  const save = async (values: any) => {
    if (!mode) return
    if (mode === 'dispatch' && !values.shipper_id && !values.warehouse_id) {
      message.warning('Vui lòng chọn nhân viên vận chuyển hoặc kho trước khi lưu')
      return
    }
    if (mode === 'status' && ['FAILED', 'CANCELLED'].includes(values.status) && !String(values.note || '').trim()) {
      message.warning('Vui lòng nhập lý do khi giao thất bại hoặc hủy vận đơn')
      return
    }

    setSaving(true)
    try {
      if (mode === 'create') {
        const response = await api.post('/admin/orders', values)
        message.success('Đã tiếp nhận vận đơn')
        closeModal()
        await load()
        if (response.data?.data?.order_id) await openDetail(response.data.data.order_id)
        return
      }

      if (!detail?.data?.order_id) {
        message.error('Không xác định được vận đơn cần cập nhật. Vui lòng mở lại chi tiết đơn.')
        return
      }

      if (mode === 'dispatch') {
        const payload = {
          shipper_id: values.shipper_id ? Number(values.shipper_id) : null,
          warehouse_id: values.warehouse_id ? Number(values.warehouse_id) : null
        }
        await api.patch(`/admin/orders/${detail.data.order_id}/dispatch`, payload)
        message.success('Đã lưu phân công nhân viên vận chuyển và kho')
      } else {
        await api.patch(`/admin/orders/${detail.data.order_id}/status`, values)
        message.success('Đã cập nhật trạng thái vận đơn')
      }

      const currentOrderId = detail.data.order_id
      closeModal()
      await openDetail(currentOrderId)
      await load()
    } catch (requestError: any) {
      message.error(requestError.response?.data?.message || 'Không thể lưu dữ liệu. Vui lòng kiểm tra kết nối máy chủ.')
    } finally {
      setSaving(false)
    }
  }

  const order = detail?.data
  const currentStatus = order?.status?.status_code
  const availableTransitions = transitions[currentStatus] || []

  const columns = [
    {
      title: 'Vận đơn', width: 205,
      render: (_: any, record: any) => <>
        <strong className="code-text">{record.order_code}</strong>
        <div className="muted">{record.shipment?.tracking_code || '—'}</div>
      </>
    },
    {
      title: 'Người gửi / người nhận', width: 205,
      render: (_: any, record: any) => <>
        {record.sender_name || record.customer?.full_name}
        <div className="muted">{record.receiver_name || '—'} · {record.receiver_phone || '—'}</div>
      </>
    },
    {
      title: 'Trạng thái', width: 165,
      render: (_: any, record: any) => <Tag color={statusColor[record.status?.status_code] || 'default'}>{record.status?.status_name || '—'}</Tag>
    },
    {
      title: 'Điều phối', width: 180,
      render: (_: any, record: any) => <>
        {record.shipment?.shipper?.full_name || 'Chưa phân công'}
        <div className="muted">{record.shipment?.current_warehouse?.warehouse_name || 'Chưa có kho'}</div>
      </>
    },
    { title: 'Phí giao', width: 110, render: (_: any, record: any) => money(record.total_amount) },
    { title: 'Ngày tạo', width: 150, render: (_: any, record: any) => new Date(record.created_at).toLocaleString('vi-VN') },
    { title: 'Thao tác', width: 100, render: (_: any, record: any) => <Button icon={<EyeOutlined />} onClick={() => void openDetail(record.order_id)}>Chi tiết</Button> }
  ]

  return <div className="page-stack">
    <div className="page-heading">
      <div>
        <Typography.Title level={2}>Quản lý vận đơn</Typography.Title>
        <Typography.Text type="secondary">Tiếp nhận, điều phối và theo dõi hành trình giao nhận</Typography.Text>
      </div>
      <Button type="primary" icon={<PlusOutlined />} onClick={() => openMode('create')}>Tiếp nhận vận đơn</Button>
    </div>

    <Card className="table-card" bordered={false}>
      <div className="table-toolbar">
        <OrderFilters filters={filters} options={options} setFilters={value => { setPage(1); setFilters(value) }} />
        <Button icon={<ReloadOutlined />} onClick={() => void load()}>Làm mới</Button>
      </div>
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
      <Table
        rowKey="order_id"
        columns={columns}
        dataSource={rows}
        loading={loading}
        scroll={{ x: 1100 }}
        pagination={{
          current: page,
          pageSize: limit,
          total,
          showSizeChanger: true,
          onChange: (nextPage, nextLimit) => { setPage(nextPage); setLimit(nextLimit) },
          showTotal: value => `Tổng ${value} vận đơn`
        }}
      />
    </Card>

    <Drawer title={order?.order_code || 'Chi tiết vận đơn'} width={720} open={!!detail} onClose={() => setDetail(null)}>
      {order && <>
        <Space wrap style={{ marginBottom: 20 }}>
          <Tag color={statusColor[currentStatus] || 'default'}>{order.status?.status_name}</Tag>
          {!['DELIVERED', 'CANCELLED', 'DELIVERING'].includes(currentStatus) && <Button icon={<UserSwitchOutlined />} onClick={() => openMode('dispatch')}>Điều phối</Button>}
          {availableTransitions.length > 0 && <Button type="primary" onClick={() => openMode('status')}>Cập nhật trạng thái</Button>}
        </Space>
        <Descriptions bordered column={1} size="small">
          <Descriptions.Item label="Mã theo dõi">{order.shipment?.tracking_code || '—'}</Descriptions.Item>
          <Descriptions.Item label="Người gửi">{order.sender_name || order.customer?.full_name} · {order.sender_phone}<br />{order.sender_address}</Descriptions.Item>
          <Descriptions.Item label="Người nhận">{order.receiver_name || '—'} · {order.receiver_phone}<br />{order.receiver_address}</Descriptions.Item>
          <Descriptions.Item label="Hàng hóa / khối lượng">{order.goods || '—'} · {order.weight || 0} kg</Descriptions.Item>
          <Descriptions.Item label="Khu vực">{order.area || '—'}</Descriptions.Item>
          <Descriptions.Item label="Phí / COD">{money(order.total_amount)} / {money(order.shipment?.cod_amount)}</Descriptions.Item>
          <Descriptions.Item label="Thanh toán">{order.payment_method}</Descriptions.Item>
          <Descriptions.Item label="Nhân viên vận chuyển">{order.shipment?.shipper?.full_name || 'Chưa phân công'}</Descriptions.Item>
          <Descriptions.Item label="Kho">{order.shipment?.current_warehouse?.warehouse_name || 'Chưa có kho'}</Descriptions.Item>
          <Descriptions.Item label="Ghi chú">{order.note || '—'}</Descriptions.Item>
        </Descriptions>
        <Typography.Title level={5} style={{ marginTop: 25 }}>Nhật ký hành trình</Typography.Title>
        {detail.history?.length
          ? <Timeline items={detail.history.map((item: any) => ({ children: <>
            <strong>{item.new_status?.status_name || 'Cập nhật'}</strong>
            <div className="muted">{new Date(item.changed_at).toLocaleString('vi-VN')} · {item.changer?.full_name || 'Hệ thống'}</div>
            {item.note}
          </> }))} />
          : <Typography.Text type="secondary">Chưa có lịch sử</Typography.Text>}
      </>}
    </Drawer>

    <Modal
      title={mode === 'create' ? 'Tiếp nhận vận đơn' : mode === 'dispatch' ? 'Điều phối vận đơn' : 'Cập nhật trạng thái'}
      open={!!mode}
      onCancel={closeModal}
      onOk={() => form.submit()}
      confirmLoading={saving}
      okButtonProps={{ disabled: saving }}
      forceRender
      width={mode === 'create' ? 760 : 520}
      okText="Lưu"
      cancelText="Hủy"
    >
      <Form
        form={form}
        layout="vertical"
        onFinish={save}
        onFinishFailed={({ errorFields }) => {
          if (errorFields.length) message.warning('Vui lòng kiểm tra lại các thông tin bắt buộc')
        }}
      >
        {mode === 'create' ? <>
          <Form.Item name="customer_id" label="Tài khoản gửi (Shop / khách hàng)" rules={[{ required: true, message: 'Vui lòng chọn tài khoản gửi' }]}>
            <Select showSearch optionFilterProp="label" options={options.customers} placeholder="Chọn tài khoản gửi" />
          </Form.Item>
          {!options.customers.length && <Alert type="info" showIcon message="Hãy tạo tài khoản khách hàng hoặc Shop trước khi tiếp nhận vận đơn." />}
          <Row gutter={16}>
            {[
              ['sender_name', 'Tên người gửi'], ['receiver_name', 'Tên người nhận'],
              ['sender_phone', 'Điện thoại người gửi'], ['receiver_phone', 'Điện thoại người nhận'],
              ['sender_address', 'Địa chỉ lấy hàng'], ['receiver_address', 'Địa chỉ giao hàng'],
              ['area', 'Khu vực giao hàng'], ['goods', 'Loại hàng hóa']
            ].map(([name, label]) => <Col span={12} key={name}>
              <Form.Item name={name} label={label} rules={[{ required: true, message: `Vui lòng nhập ${label.toLowerCase()}` }]}><Input /></Form.Item>
            </Col>)}
            <Col span={12}><Form.Item name="weight" label="Khối lượng (kg)" rules={[{ required: true, message: 'Vui lòng nhập khối lượng' }]}><InputNumber min={0.001} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="payment_method" label="Hình thức thanh toán" rules={[{ required: true }]}><Select options={[{ value: 'COD', label: 'Thu hộ COD' }, { value: 'PREPAID', label: 'Trả trước' }]} /></Form.Item></Col>
            <Col span={12}><Form.Item name="total_amount" label="Phí giao hàng (đ)" rules={[{ required: true }]}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
            <Col span={12}><Form.Item name="cod_amount" label="Tiền thu hộ (đ)" rules={[{ required: true }]}><InputNumber min={0} style={{ width: '100%' }} /></Form.Item></Col>
          </Row>
          <Form.Item name="note" label="Ghi chú"><Input.TextArea rows={2} /></Form.Item>
        </> : mode === 'dispatch' ? <>
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 16 }}
            message="Chọn nhân viên vận chuyển và kho phụ trách. Có thể cập nhật một trong hai thông tin; ít nhất phải chọn một mục."
          />
          <Form.Item name="shipper_id" label="Nhân viên vận chuyển">
            <Select allowClear showSearch optionFilterProp="label" options={options.shippers} placeholder="Chọn nhân viên vận chuyển đang hoạt động" />
          </Form.Item>
          <Form.Item name="warehouse_id" label="Kho">
            <Select allowClear showSearch optionFilterProp="label" options={options.warehouses} placeholder="Chọn kho đang hoạt động" />
          </Form.Item>
        </> : mode === 'status' ? <>
          <Form.Item name="status" label="Trạng thái tiếp theo" rules={[{ required: true, message: 'Vui lòng chọn trạng thái' }]}>
            <Select options={availableTransitions.map(value => ({ value, label: statusLabel[value] }))} />
          </Form.Item>
          <Form.Item name="note" label="Ghi chú / lý do (bắt buộc nếu thất bại hoặc hủy)"><Input.TextArea rows={3} /></Form.Item>
        </> : null}
      </Form>
    </Modal>
  </div>
}
