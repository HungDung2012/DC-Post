import { useCallback, useEffect, useState } from 'react'
import { Alert, Button, Card, Col, Input, Modal, Row, Select, Space, Statistic, Table, Tag, Typography, message } from 'antd'
import { CheckCircleOutlined, ClockCircleOutlined, EnvironmentOutlined, ReloadOutlined, SearchOutlined, TruckOutlined, WarningOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import api from '../api/client'
import { money, statusColor, statusLabel } from './orderShared'

type OrderRow = {
  order_id: number
  order_code: string
  sender_name: string
  sender_phone: string
  sender_address: string
  receiver_name: string
  receiver_phone: string
  receiver_address: string
  goods: string
  weight: number
  note: string
  status?: { status_code: string; status_name: string }
  shipment?: {
    tracking_code: string
    cod_amount: number
    current_warehouse?: { warehouse_name: string }
  }
}

type Summary = Record<string, number>

const actionText: Record<string, string> = {
  PICKED_UP: 'Xác nhận đã lấy hàng',
  DELIVERING: 'Bắt đầu giao hàng',
  DELIVERED: 'Xác nhận giao thành công',
  FAILED: 'Xác nhận giao thất bại'
}

export default function ShipperOrders() {
  const [rows, setRows] = useState<OrderRow[]>([])
  const [summary, setSummary] = useState<Summary>({})
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<string>()
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [total, setTotal] = useState(0)
  const [target, setTarget] = useState<OrderRow | null>(null)
  const [nextStatus, setNextStatus] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const assignedTotal = Object.keys(summary).reduce((totalCount, code) => totalCount + (summary[code] || 0), 0)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await api.get('/shipper/orders', {
        params: { q: search, status, page, limit }
      })
      setRows(response.data.data || [])
      setTotal(response.data.pagination?.total || 0)
      setSummary(response.data.summary || {})
    } catch (requestError: any) {
      setError(requestError.response?.data?.message || 'Không tải được danh sách vận đơn')
    } finally {
      setLoading(false)
    }
  }, [search, status, page, limit])

  useEffect(() => { void load() }, [load])

  const openAction = (record: OrderRow, value: string) => {
    setTarget(record)
    setNextStatus(value)
    setNote('')
  }

  const submitAction = async () => {
    if (!target || !nextStatus) return
    if (nextStatus === 'FAILED' && !note.trim()) {
      message.warning('Vui lòng nhập lý do giao hàng thất bại')
      return
    }
    setSaving(true)
    try {
      await api.patch(`/shipper/orders/${target.order_id}/status`, { status: nextStatus, note: note.trim() })
      message.success('Đã cập nhật trạng thái vận đơn')
      setTarget(null)
      await load()
    } catch (requestError: any) {
      message.error(requestError.response?.data?.message || 'Không thể cập nhật vận đơn')
    } finally {
      setSaving(false)
    }
  }

  const renderActions = (record: OrderRow) => {
    const code = record.status?.status_code
    if (code === 'PENDING_PICKUP') {
      return <Button type="primary" size="small" onClick={() => openAction(record, 'PICKED_UP')}>Xác nhận lấy hàng</Button>
    }
    if (code === 'PICKED_UP' || code === 'WAITING_DELIVERY') {
      return <Button type="primary" size="small" icon={<TruckOutlined />} onClick={() => openAction(record, 'DELIVERING')}>Bắt đầu giao</Button>
    }
    if (code === 'DELIVERING') {
      return <Space wrap>
        <Button type="primary" size="small" icon={<CheckCircleOutlined />} onClick={() => openAction(record, 'DELIVERED')}>Đã giao</Button>
        <Button danger size="small" icon={<WarningOutlined />} onClick={() => openAction(record, 'FAILED')}>Giao thất bại</Button>
      </Space>
    }
    return <Typography.Text type="secondary">Không có thao tác</Typography.Text>
  }

  const columns: ColumnsType<OrderRow> = [
    {
      title: 'Mã vận đơn', width: 175, render: (_, record) => <>
        <strong className="code-text">{record.order_code}</strong>
        <div className="muted">{record.shipment?.tracking_code || '—'}</div>
      </>
    },
    {
      title: 'Người gửi', width: 190, render: (_, record) => <>
        <strong>{record.sender_name || '—'}</strong>
        <div className="muted">{record.sender_phone || '—'}</div>
        <div className="muted">{record.sender_address || '—'}</div>
      </>
    },
    {
      title: 'Người nhận', width: 210, render: (_, record) => <>
        <strong>{record.receiver_name || '—'}</strong>
        <div className="muted">{record.receiver_phone || '—'}</div>
        <div className="muted"><EnvironmentOutlined /> {record.receiver_address || '—'}</div>
      </>
    },
    {
      title: 'Hàng hóa', width: 150, render: (_, record) => <>
        <span>{record.goods || '—'}</span>
        <div className="muted">Khối lượng: {record.weight || 0} kg</div>
      </>
    },
    {
      title: 'Trạng thái', width: 145, render: (_, record) => {
        const code = record.status?.status_code || ''
        return <Tag color={statusColor[code] || 'default'}>{record.status?.status_name || statusLabel[code] || 'Chưa xác định'}</Tag>
      }
    },
    {
      title: 'Thu hộ COD', width: 125, render: (_, record) => money(record.shipment?.cod_amount || 0)
    },
    { title: 'Thao tác', width: 205, fixed: 'right', render: (_, record) => renderActions(record) }
  ]

  return <div className="page-stack">
    <div className="page-heading">
      <div>
        <Typography.Title level={2}>Đơn hàng được phân công</Typography.Title>
        <Typography.Text type="secondary">Theo dõi đơn được giao và cập nhật kết quả lấy hàng, giao hàng.</Typography.Text>
      </div>
      <Button icon={<ReloadOutlined />} onClick={() => void load()}>Làm mới</Button>
    </div>

    <Row gutter={[14, 14]}>
      <Col xs={12} md={6}><Card className="stat-card"><Statistic title="Tổng đơn được giao" value={assignedTotal} prefix={<TruckOutlined />} /></Card></Col>
      <Col xs={12} md={6}><Card className="stat-card"><Statistic title="Chờ lấy hàng" value={summary.PENDING_PICKUP || 0} prefix={<ClockCircleOutlined />} /></Card></Col>
      <Col xs={12} md={6}><Card className="stat-card"><Statistic title="Đang giao" value={summary.DELIVERING || 0} prefix={<EnvironmentOutlined />} /></Card></Col>
      <Col xs={12} md={6}><Card className="stat-card"><Statistic title="Đã giao" value={summary.DELIVERED || 0} prefix={<CheckCircleOutlined />} /></Card></Col>
    </Row>

    <Card bordered={false} className="table-card">
      <div className="table-toolbar">
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Tìm mã vận đơn, người nhận hoặc số điện thoại"
          value={search}
          onChange={event => { setPage(1); setSearch(event.target.value) }}
          onPressEnter={() => void load()}
          className="search-input"
        />
        <Select
          allowClear
          placeholder="Lọc theo trạng thái"
          style={{ width: 190 }}
          value={status}
          onChange={value => { setPage(1); setStatus(value) }}
          options={Object.entries(statusLabel).map(([value, label]) => ({ value, label }))}
        />
      </div>
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
      <Table
        rowKey="order_id"
        columns={columns}
        dataSource={rows}
        loading={loading}
        scroll={{ x: 1180 }}
        pagination={{
          current: page,
          pageSize: limit,
          total,
          showSizeChanger: true,
          showTotal: value => `Tổng ${value} vận đơn`,
          onChange: (nextPage, nextLimit) => { setPage(nextPage); setLimit(nextLimit) }
        }}
      />
    </Card>

    <Modal
      title={actionText[nextStatus] || 'Cập nhật vận đơn'}
      open={!!target}
      onCancel={() => setTarget(null)}
      onOk={() => void submitAction()}
      okText="Xác nhận"
      cancelText="Hủy"
      confirmLoading={saving}
      destroyOnClose
    >
      {target && <>
        <Typography.Paragraph>
          Vận đơn <strong>{target.order_code}</strong> - người nhận: <strong>{target.receiver_name}</strong>.
        </Typography.Paragraph>
        {nextStatus === 'FAILED' ? <>
          <Typography.Text type="danger">Vui lòng ghi rõ lý do giao hàng thất bại.</Typography.Text>
          <Input.TextArea rows={3} value={note} onChange={event => setNote(event.target.value)} placeholder="Nhập lý do giao hàng thất bại" maxLength={2000} />
        </> : <Input.TextArea rows={2} value={note} onChange={event => setNote(event.target.value)} placeholder="Ghi chú (nếu có)" maxLength={2000} />}
      </>}
    </Modal>
  </div>
}
