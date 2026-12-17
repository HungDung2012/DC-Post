import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Button, Card, Col, Descriptions, Form, Input, List, Modal, Row, Select, Space, Statistic, Table, Tag, Tooltip, Typography, message } from 'antd'
import { CheckCircleOutlined, ClockCircleOutlined, EnvironmentOutlined, ReloadOutlined, SearchOutlined, TruckOutlined, WarningOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import api from '../api/client'
import { respondToShipperOffer } from '../api/shipperOffers'
import { createShipperWarehouseClient } from '../api/warehouseClient'
import { useShipperGPS } from '../auth/ShipperGPSContext'
import { LocationOverviewMap } from '../components/LocationPickerMap'
import { parseCoordinates } from '../components/locationPicker'
import type { TransferLeg, WarehouseTransferRequest } from '../types/warehouse'
import { money, statusColor, statusLabel } from './orderShared'
import { shipmentCharges } from './warehouse/warehouseOperations'
import { shipperWarehouseActions, warehouseTransferRequest } from './warehouse/transferRouting'
import type { WarehouseTransferValues } from './warehouse/transferRouting'
import { MutationModal, QueryError, useWarehouseQuery } from './warehouse/warehouseUI'

type OrderRow = {
  shipment_id: number
  tracking_code: string
  sender_name: string
  sender_phone: string
  sender_address: string
  sender_lat?: number | null
  sender_lng?: number | null
  sender_address_note?: string | null
  receiver_name: string
  receiver_phone: string
  receiver_address: string
  recipient_lat?: number | null
  recipient_lng?: number | null
  recipient_address_note?: string | null
  goods_name: string
  total_weight: number
  note: string
  status?: { status_code: string; status_name: string }
  shipping_fee: number
  shipping_payer?: 'SENDER' | 'RECIPIENT'
  cod_amount?: number
  recipient_collect_amount?: number
  current_warehouse_id?: number | null
  destination_warehouse_id?: number | null
  next_warehouse_id?: number | null
  next_warehouse_name?: string | null
  next_warehouse_address?: string | null
  pending_receive_warehouse_id?: number | null
  pending_receive_warehouse_name?: string | null
  transfer_legs?: TransferLeg[]
}

type PendingOffer = OrderRow & { offer_id: number; offered_at: string }

function assignmentCharges(record: OrderRow) {
  return shipmentCharges({
    shippingFee: record.shipping_fee,
    shippingPayer: record.shipping_payer,
    codAmount: record.cod_amount,
    recipientCollectAmount: record.recipient_collect_amount,
  })
}

function RecipientCollection({ amount }: { amount: number }) {
  return amount > 0
    ? <Tag color="gold"><strong>{money(amount)}</strong></Tag>
    : <Typography.Text type="secondary">0 ₫ (Đã/Người gửi trả)</Typography.Text>
}

type Summary = Record<string, number>

const actionText: Record<string, string> = {
  PICKED_UP: 'Xác nhận đã lấy hàng',
  DELIVERING: 'Bắt đầu giao người nhận',
  DELIVERED: 'Xác nhận giao thành công',
  FAILED: 'Xác nhận giao thất bại'
}

const shipperWarehouseClient = createShipperWarehouseClient(api)

function WarehouseHandoverDialog({ order, onClose, onSaved }: {
  order: OrderRow; onClose: () => void; onSaved: () => void
}) {
  const warehouses = useWarehouseQuery(shipperWarehouseClient.listWarehouses)
  const previous = useRef<WarehouseTransferRequest>()
  const options = (warehouses.data ?? []).map(wh => ({
    value: wh.warehouse_id,
    label: [wh.warehouse_name, wh.address].filter(Boolean).join(' · '),
  }))
  if (order.next_warehouse_id != null && !options.some(wh => wh.value === order.next_warehouse_id)) {
    options.unshift({
      value: order.next_warehouse_id,
      label: [order.next_warehouse_name ?? ('Kho #' + order.next_warehouse_id), order.next_warehouse_address].filter(Boolean).join(' · '),
    })
  }

  return <MutationModal<WarehouseTransferValues> title={'Giao đến kho · ' + order.tracking_code}
    initialValues={{ warehouse_id: order.next_warehouse_id ?? undefined }} onClose={onClose}
    okText="Xác nhận bàn giao" success="Đã bàn giao vận đơn đến kho"
    onSave={async values => {
      const body = warehouseTransferRequest({ ...values, warehouse_id: order.next_warehouse_id ?? values.warehouse_id }, previous.current)
      previous.current = body
      try {
        await shipperWarehouseClient.handoverToWarehouse(order.shipment_id, body)
      } catch (error: any) {
        throw new Error(error.response?.data?.message || 'Chưa thể bàn giao vận đơn đến kho. Vui lòng thử lại.')
      }
      onSaved()
    }}>
    <QueryError error={warehouses.error} retry={warehouses.reload} />
    <Form.Item name="warehouse_id" label="Kho bàn giao" rules={[{ required: true, message: 'Chọn kho bàn giao' }]}>
      <Select disabled={order.next_warehouse_id != null} showSearch optionFilterProp="label" options={options} loading={warehouses.loading} />
    </Form.Item>
    <Form.Item name="note" label="Ghi chú" rules={[{ max: 500 }]}>
      <Input.TextArea rows={3} maxLength={500} />
    </Form.Item>
  </MutationModal>
}

export default function ShipperOrders() {
  const { syncDeliveringCount, refreshDeliveringCount } = useShipperGPS()
  const loadVersion = useRef(0)
  const [rows, setRows] = useState<OrderRow[]>([])
  const [offers, setOffers] = useState<PendingOffer[]>([])
  const [offerTarget, setOfferTarget] = useState<PendingOffer>()
  const [declineReason, setDeclineReason] = useState('')
  const [responding, setResponding] = useState<{ offerID: number; action: 'accept' | 'decline' }>()
  const [revision, setRevision] = useState(0)
  const [summary, setSummary] = useState<Summary>({})
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<string>()
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [total, setTotal] = useState(0)
  const [target, setTarget] = useState<OrderRow | null>(null)
  const [handoverOrder, setHandoverOrder] = useState<OrderRow>()
  const [mapOrder, setMapOrder] = useState<OrderRow | null>(null)
  const [nextStatus, setNextStatus] = useState('')
  const [note, setNote] = useState('')
  const [requestKey, setRequestKey] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const assignedTotal = Object.keys(summary).reduce((totalCount, code) => totalCount + (summary[code] || 0), 0)
  const targetCharges = target && assignmentCharges(target)

  const load = useCallback(async () => {
    const version = ++loadVersion.current
    setLoading(true)
    setError('')
    try {
      const response = await api.get('/shipper/orders', {
        params: { q: search, status, page, limit }
      })
      if (loadVersion.current !== version) return
      const orderSummary = response.data.summary || {}
      setRows(response.data.data || [])
      setOffers(response.data.pending_offers ?? [])
      setTotal(response.data.pagination?.total || 0)
      setSummary(orderSummary)
      if (search.trim()) void refreshDeliveringCount()
      else syncDeliveringCount(orderSummary.DELIVERING ?? 0)
    } catch (requestError: any) {
      if (loadVersion.current === version) setError(requestError.response?.data?.message || 'Không tải được danh sách vận đơn')
    } finally {
      if (loadVersion.current === version) setLoading(false)
    }
  }, [search, status, page, limit, syncDeliveringCount, refreshDeliveringCount])

  useEffect(() => {
    void load()
    return () => { loadVersion.current++ }
  }, [load, revision])

  const submitOffer = async (offer: PendingOffer, action: 'accept' | 'decline') => {
    if (responding) return
    setResponding({ offerID: offer.offer_id, action })
    try {
      const feedback = await respondToShipperOffer(api, offer.shipment_id, action, declineReason)
      void message.success(feedback || (action === 'accept' ? 'Đã chấp nhận đơn hàng' : 'Đã từ chối đơn hàng'))
      loadVersion.current++
      setOffers(current => current.filter(row => row.offer_id !== offer.offer_id))
      setOfferTarget(undefined)
      setRevision(current => current + 1)
    } catch (requestError: any) {
      void message.error(requestError.response?.data?.message || 'Chưa thể xác nhận đề xuất giao hàng. Vui lòng thử lại.')
      if ([404, 409].includes(requestError.response?.status)) {
        setOfferTarget(undefined)
        setRevision(current => current + 1)
      }
    } finally {
      setResponding(undefined)
    }
  }

  const openAction = (record: OrderRow, value: string) => {
    setTarget(record)
    setNextStatus(value)
    setNote('')
    setRequestKey(crypto.randomUUID())
  }

  const submitAction = async () => {
    if (!target || !nextStatus) return
    if (nextStatus === 'FAILED' && !note.trim()) {
      message.warning('Vui lòng nhập lý do giao hàng thất bại')
      return
    }
    setSaving(true)
    try {
      await api.patch(`/shipper/orders/${target.shipment_id}/status`, { status: nextStatus, note: note.trim(), request_key: requestKey })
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
    if (record.pending_receive_warehouse_id != null) return null
    if (code === 'PENDING_PICKUP') {
      return <Button type="primary" size="small" onClick={() => openAction(record, 'PICKED_UP')}>Xác nhận lấy hàng</Button>
    }
    const warehouseActions = shipperWarehouseActions(code, record.next_warehouse_id, record.pending_receive_warehouse_id,
      record.current_warehouse_id, record.destination_warehouse_id)
    if (warehouseActions.handover || warehouseActions.lastMile) {
      return <Space direction="vertical">
        {warehouseActions.handover && <Button type={record.next_warehouse_id != null ? 'primary' : 'default'} size="small"
          onClick={() => setHandoverOrder(record)}>
          {record.next_warehouse_name ? 'Giao đến kho ' + record.next_warehouse_name : 'Giao đến kho'}
        </Button>}
        {warehouseActions.lastMile && <Button type="primary" size="small" icon={<TruckOutlined />}
          onClick={() => openAction(record, 'DELIVERING')}>Bắt đầu giao người nhận</Button>}
      </Space>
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
        <strong className="code-text">{record.tracking_code}</strong>
        {(parseCoordinates(record.sender_lat, record.sender_lng) || parseCoordinates(record.recipient_lat, record.recipient_lng)) &&
          <div><Button type="link" size="small" icon={<EnvironmentOutlined />} style={{ paddingInline: 0 }}
            onClick={() => setMapOrder(record)}>Xem bản đồ</Button></div>}
      </>
    },
    {
      title: 'Người gửi', width: 190, render: (_, record) => <>
        <strong>{record.sender_name || '—'}</strong>
        <div className="muted">{record.sender_phone || '—'}</div>
        <div className="muted">{record.sender_address || '—'}</div>
        {record.sender_address_note && <div className="muted">{record.sender_address_note}</div>}
      </>
    },
    {
      title: 'Người nhận', width: 210, render: (_, record) => <>
        <strong>{record.receiver_name || '—'}</strong>
        <div className="muted">{record.receiver_phone || '—'}</div>
        <div className="muted"><EnvironmentOutlined /> {record.receiver_address || '—'}</div>
        {record.recipient_address_note && <div className="muted">{record.recipient_address_note}</div>}
      </>
    },
    {
      title: 'Hàng hóa', width: 150, render: (_, record) => <>
        <span>{record.goods_name || '—'}</span>
        <div className="muted">Khối lượng: {record.total_weight || 0} kg</div>
      </>
    },
    {
      title: 'Trạng thái', width: 145, render: (_, record) => {
        const code = record.status?.status_code || ''
        return <Space direction="vertical" size={4}>
          <Tag color={statusColor[code] || 'default'}>{record.status?.status_name || statusLabel[code] || 'Chưa xác định'}</Tag>
          {record.pending_receive_warehouse_id != null
            ? <Tooltip title={`Đã bàn giao đến ${record.pending_receive_warehouse_name ?? ('kho #' + record.pending_receive_warehouse_id)} — chờ kho tiếp nhận`}>
              <Tag color="orange">Đã bàn giao đến kho</Tag>
            </Tooltip>
            : record.next_warehouse_name && <Tag color="blue" style={{ whiteSpace: 'normal' }}>
              Kho tiếp theo · {record.next_warehouse_name}
            </Tag>}
        </Space>
      }
    },
    {
      title: 'Phí vận chuyển', width: 125, render: (_, record) => money(record.shipping_fee)
    },
    {
      title: 'Người trả cước', width: 130, render: (_, record) => assignmentCharges(record).payerLabel
    },
    {
      title: 'COD', width: 120, render: (_, record) => money(assignmentCharges(record).codAmount)
    },
    {
      title: 'Thu người nhận', width: 175, render: (_, record) => <RecipientCollection amount={assignmentCharges(record).recipientCollectAmount} />
    },
    { title: 'Thao tác', width: 240, fixed: 'right', render: (_, record) => renderActions(record) }
  ]

  return <div className="page-stack">
    <div className="page-heading">
      <div>
        <Typography.Title level={2}>Đơn hàng được phân công</Typography.Title>
        <Typography.Text type="secondary">Theo dõi đơn được giao và cập nhật kết quả lấy hàng, giao hàng.</Typography.Text>
      </div>
      <Button icon={<ReloadOutlined />} onClick={() => void load()}>Làm mới</Button>
    </div>

    {offers.length > 0 && <Card title={<Space><ClockCircleOutlined />Đơn hàng chờ xác nhận ({offers.length})</Space>}>
      <List rowKey="offer_id" dataSource={offers} renderItem={offer => {
        const charges = assignmentCharges(offer)
        return <List.Item>
          <Space wrap size={[24, 12]} style={{ width: '100%', justifyContent: 'space-between' }}>
            <Space direction="vertical" size={2}>
              <Typography.Text strong>{offer.tracking_code}</Typography.Text>
              <Typography.Text>Người gửi {offer.sender_name || '—'} · Người nhận {offer.receiver_name || '—'}</Typography.Text>
              <Typography.Text>{offer.total_weight} kg · COD {money(charges.codAmount)} · Thu người nhận {money(charges.recipientCollectAmount)}</Typography.Text>
              <Typography.Text type="secondary">Đề xuất lúc {new Date(offer.offered_at).toLocaleString('vi-VN')}</Typography.Text>
            </Space>
            <Space wrap>
              <Button type="primary" disabled={!!responding}
                loading={responding?.offerID === offer.offer_id && responding?.action === 'accept'}
                onClick={() => void submitOffer(offer, 'accept')}>Chấp nhận</Button>
              <Button danger disabled={!!responding} onClick={() => {
                setDeclineReason('')
                setOfferTarget(offer)
              }}>Từ chối</Button>
            </Space>
          </Space>
        </List.Item>
      }} />
    </Card>}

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
        rowKey="shipment_id"
        columns={columns}
        dataSource={rows}
        loading={loading}
        scroll={{ x: 1660 }}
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

    {handoverOrder && <WarehouseHandoverDialog order={handoverOrder} onClose={() => setHandoverOrder(undefined)}
      onSaved={() => { void load() }} />}
    {mapOrder && <Modal open title={'Bản đồ vận đơn · ' + mapOrder.tracking_code} footer={null}
      onCancel={() => setMapOrder(null)}>
      <LocationOverviewMap label="Bản đồ điểm gửi và nhận" pins={[
        { label: 'Người gửi', latitude: mapOrder.sender_lat, longitude: mapOrder.sender_lng, color: 'blue' },
        { label: 'Người nhận', latitude: mapOrder.recipient_lat, longitude: mapOrder.recipient_lng, color: 'green' },
      ]} />
    </Modal>}
    <Modal open={!!offerTarget} title={'Từ chối đơn hàng · ' + (offerTarget?.tracking_code ?? '')}
      onCancel={() => { if (!responding) setOfferTarget(undefined) }}
      onOk={() => { if (offerTarget) void submitOffer(offerTarget, 'decline') }}
      confirmLoading={responding?.action === 'decline'} okButtonProps={{ danger: true }}
      okText="Từ chối" cancelText="Hủy">
      <Input.TextArea aria-label="Lý do từ chối (không bắt buộc)" placeholder="Lý do từ chối (không bắt buộc)"
        rows={3} maxLength={500} showCount value={declineReason} onChange={event => setDeclineReason(event.target.value)} />
    </Modal>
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
          Vận đơn <strong>{target.tracking_code}</strong> - người nhận: <strong>{target.receiver_name}</strong>.
        </Typography.Paragraph>
        {targetCharges && <Descriptions bordered size="small" column={1} style={{ marginBottom: 16 }} items={[
          { key: 'fee', label: 'Phí vận chuyển', children: money(targetCharges.shippingFee) },
          { key: 'payer', label: 'Người trả cước', children: targetCharges.payerLabel },
          { key: 'cod', label: 'COD', children: money(targetCharges.codAmount) },
          { key: 'collect', label: 'Thu người nhận', children: <RecipientCollection amount={targetCharges.recipientCollectAmount} /> },
        ]} />}
        {nextStatus === 'FAILED' ? <>
          <Typography.Text type="danger">Vui lòng ghi rõ lý do giao hàng thất bại.</Typography.Text>
          <Input.TextArea rows={3} value={note} onChange={event => setNote(event.target.value)} placeholder="Nhập lý do giao hàng thất bại" maxLength={2000} />
        </> : <Input.TextArea rows={2} value={note} onChange={event => setNote(event.target.value)} placeholder="Ghi chú (nếu có)" maxLength={2000} />}
      </>}
    </Modal>
  </div>
}
