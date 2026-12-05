import { useCallback, useEffect, useState } from 'react'
import {
  Alert, Button, Card, Col, Descriptions, Drawer, Empty, Input, Modal,
  Row, Select, Space, Statistic, Steps, Table, Tag, Typography, message
} from 'antd'
import {
  CheckCircleOutlined, ClockCircleOutlined, EnvironmentOutlined, EyeOutlined,
  InboxOutlined, ReloadOutlined, SearchOutlined, TruckOutlined, WarningOutlined, SafetyCertificateOutlined
} from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import api from '../api/client'
import { useAuth } from '../auth/AuthContext'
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
  total_amount?: number
  payment_method?: string
  created_at?: string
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

const formatDate = (value?: string) => value ? new Date(value).toLocaleString('vi-VN') : '—'

export default function ShipperOrders() {
  const { user } = useAuth()
  const [rows, setRows] = useState<OrderRow[]>([])
  const [summary, setSummary] = useState<Summary>({})
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<string>()
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [total, setTotal] = useState(0)
  const [target, setTarget] = useState<OrderRow | null>(null)
  const [detail, setDetail] = useState<OrderRow | null>(null)
  const [nextStatus, setNextStatus] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const assignedTotal = Object.keys(summary).reduce((sum, code) => sum + Number(summary[code] || 0), 0)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await api.get('/shipper/orders', { params: { q: search, status, page, limit } })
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
      title: 'Mã vận đơn', width: 170,
      render: (_, record) => <button type="button" className="shipper-code-button" onClick={() => setDetail(record)}>
        <strong className="code-text">{record.order_code}</strong>
        <span>{record.shipment?.tracking_code || 'Chưa có mã theo dõi'}</span>
      </button>
    },
    {
      title: 'Người nhận', width: 205,
      render: (_, record) => <>
        <strong>{record.receiver_name || '—'}</strong>
        <div className="muted">{record.receiver_phone || '—'}</div>
        <div className="muted shipper-address-cell"><EnvironmentOutlined /> {record.receiver_address || '—'}</div>
      </>
    },
    {
      title: 'Thông tin hàng', width: 155,
      render: (_, record) => <>
        <strong>{record.goods || 'Hàng hóa'}</strong>
        <div className="muted">Khối lượng: {record.weight || 0} kg</div>
      </>
    },
    {
      title: 'Trạng thái', width: 145,
      render: (_, record) => {
        const code = record.status?.status_code || ''
        return <Tag color={statusColor[code] || 'default'}>{record.status?.status_name || statusLabel[code] || 'Chưa xác định'}</Tag>
      }
    },
    { title: 'Thu hộ COD', width: 125, render: (_, record) => <strong>{money(record.shipment?.cod_amount || 0)}</strong> },
    {
      title: 'Thao tác', width: 255, fixed: 'right',
      render: (_, record) => <Space wrap>
        <Button size="small" icon={<EyeOutlined />} onClick={() => setDetail(record)}>Chi tiết</Button>
        {renderActions(record)}
      </Space>
    }
  ]

  const stats = [
    { title: 'Tổng đơn được giao', value: assignedTotal, icon: <InboxOutlined />, tone: 'blue' },
    { title: 'Chờ lấy hàng', value: summary.PENDING_PICKUP || 0, icon: <ClockCircleOutlined />, tone: 'orange' },
    { title: 'Đang giao', value: summary.DELIVERING || 0, icon: <TruckOutlined />, tone: 'purple' },
    { title: 'Đã giao thành công', value: summary.DELIVERED || 0, icon: <CheckCircleOutlined />, tone: 'green' },
    { title: 'Giao thất bại', value: summary.FAILED || 0, icon: <WarningOutlined />, tone: 'red' }
  ]

  return <div className="page-stack shipper-dashboard">
    <section className="shipper-welcome">
      <div className="shipper-welcome-copy">
        <span className="eyebrow">KHU VỰC LÀM VIỆC · NHÂN VIÊN VẬN CHUYỂN</span>
        <Typography.Title level={3}>Xin chào, {user?.full_name || 'bạn'}!</Typography.Title>
        <Typography.Paragraph>
          Chúc bạn một ngày làm việc an toàn. Theo dõi các vận đơn được phân công và cập nhật trạng thái giao nhận tại đây.
        </Typography.Paragraph>
        <Space wrap>
          <Tag color="blue" icon={<SafetyCertificateOutlined />}>Tài khoản nhân viên</Tag>
          <Tag color="success">Đang hoạt động</Tag>
        </Space>
      </div>
      <div className="shipper-welcome-art" aria-hidden="true"><TruckOutlined /></div>
    </section>

    <div className="shipper-section-heading">
      <div>
        <Typography.Title level={4}>Tình hình công việc</Typography.Title>
        <Typography.Text type="secondary">Số liệu được cập nhật theo danh sách vận đơn của bạn.</Typography.Text>
      </div>
      <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>Làm mới</Button>
    </div>

    <Row gutter={[14, 14]}>
      {stats.map(item => <Col xs={12} sm={8} xl={4} key={item.title}>
        <Card className={`shipper-stat-card tone-${item.tone}`} bordered={false}>
          <div className="shipper-stat-head">
            <span>{item.title}</span>
            <span className="shipper-stat-icon">{item.icon}</span>
          </div>
          <Statistic value={item.value} />
        </Card>
      </Col>)}
    </Row>

    <Card className="shipper-guide-card" bordered={false}>
      <div className="shipper-section-heading compact">
        <div>
          <Typography.Title level={5}>Quy trình xử lý vận đơn</Typography.Title>
          <Typography.Text type="secondary">Thực hiện theo đúng thứ tự trạng thái của đơn hàng.</Typography.Text>
        </div>
      </div>
      <Steps
        size="small"
        responsive
        items={[
          { title: 'Chờ lấy hàng', description: 'Nhận đơn được giao' },
          { title: 'Đã lấy hàng', description: 'Xác nhận đã nhận kiện' },
          { title: 'Đang giao', description: 'Di chuyển đến người nhận' },
          { title: 'Hoàn tất', description: 'Giao thành công hoặc báo thất bại' }
        ]}
      />
    </Card>

    <Card bordered={false} className="table-card shipper-orders-card">
      <div className="shipper-section-heading compact">
        <div>
          <Typography.Title level={5}>Danh sách vận đơn</Typography.Title>
          <Typography.Text type="secondary">Chỉ hiển thị các vận đơn được phân công cho tài khoản của bạn.</Typography.Text>
        </div>
        <Tag color="blue">{total.toLocaleString('vi-VN')} vận đơn</Tag>
      </div>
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
          style={{ width: 200 }}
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
        scroll={{ x: 1120 }}
        locale={{ emptyText: <Empty description="Chưa có vận đơn được phân công" /> }}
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

    <Drawer title={detail?.order_code || 'Chi tiết vận đơn'} width={560} open={!!detail} onClose={() => setDetail(null)}>
      {detail && <div className="shipper-order-detail">
        <Space wrap style={{ marginBottom: 18 }}>
          <Tag color={statusColor[detail.status?.status_code || ''] || 'default'}>{detail.status?.status_name || 'Chưa xác định'}</Tag>
          <Tag color="blue">{detail.shipment?.tracking_code || 'Chưa có mã theo dõi'}</Tag>
        </Space>
        <Descriptions bordered column={1} size="small">
          <Descriptions.Item label="Người gửi">
            <strong>{detail.sender_name || '—'}</strong><br />{detail.sender_phone || '—'}<br />{detail.sender_address || '—'}
          </Descriptions.Item>
          <Descriptions.Item label="Người nhận">
            <strong>{detail.receiver_name || '—'}</strong><br />{detail.receiver_phone || '—'}<br />{detail.receiver_address || '—'}
          </Descriptions.Item>
          <Descriptions.Item label="Hàng hóa">{detail.goods || '—'}</Descriptions.Item>
          <Descriptions.Item label="Khối lượng">{detail.weight || 0} kg</Descriptions.Item>
          <Descriptions.Item label="Kho hiện tại">{detail.shipment?.current_warehouse?.warehouse_name || 'Chưa cập nhật'}</Descriptions.Item>
          <Descriptions.Item label="Tiền thu hộ COD">{money(detail.shipment?.cod_amount || 0)}</Descriptions.Item>
          <Descriptions.Item label="Phí giao hàng">{money(detail.total_amount || 0)}</Descriptions.Item>
          <Descriptions.Item label="Hình thức thanh toán">{detail.payment_method || '—'}</Descriptions.Item>
          <Descriptions.Item label="Ngày tiếp nhận">{formatDate(detail.created_at)}</Descriptions.Item>
          <Descriptions.Item label="Ghi chú">{detail.note || 'Không có ghi chú'}</Descriptions.Item>
        </Descriptions>
        <div className="shipper-detail-actions">
          {renderActions(detail)}
        </div>
      </div>}
    </Drawer>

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
        <Alert
          type={nextStatus === 'FAILED' ? 'warning' : 'info'}
          showIcon
          message={nextStatus === 'FAILED' ? 'Cần ghi rõ lý do giao hàng thất bại.' : 'Xác nhận thao tác cập nhật trạng thái vận đơn.'}
          style={{ marginBottom: 16 }}
        />
        <Typography.Paragraph>
          Vận đơn <strong>{target.order_code}</strong> · Người nhận: <strong>{target.receiver_name}</strong>.
        </Typography.Paragraph>
        <Input.TextArea
          rows={3}
          value={note}
          onChange={event => setNote(event.target.value)}
          placeholder={nextStatus === 'FAILED' ? 'Nhập lý do giao hàng thất bại (bắt buộc)' : 'Ghi chú thêm (không bắt buộc)'}
          maxLength={2000}
          showCount
        />
      </>}
    </Modal>
  </div>
}

