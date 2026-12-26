import { useCallback, useRef, useState } from 'react'
import {
  Alert, App, Button, Card, Descriptions, Drawer, Empty, Form, Input, Select, Space, Spin, Steps, Table, Tag, Timeline, Typography,
} from 'antd'
import type { TableColumnsType } from 'antd'
import { BarcodeOutlined } from '@ant-design/icons'
import { createSearchParams, Link, useSearchParams } from 'react-router-dom'
import warehouseApi from '../../api/warehouseClient'
import { useAuth } from '../../auth/AuthContext'
import { parcelAssignmentPath } from '../../auth/roles'
import { LocationOverviewMap } from '../../components/LocationPickerMap'
import type { CustomerContact, ScanTrackingEventReq, ShipmentOperation, ShipmentTrackingResponse, TransferLeg, WarehouseTransferRequest } from '../../types/warehouse'
import { findParcelsByStatus, nextScanStatuses, parcelListRow, parcelStatus, scanRequest, shipmentCharges } from './warehouseOperations'
import type { ParcelListRow } from './warehouseOperations'
import { shipmentScanStatuses, warehouseRouteActions, warehouseTransferRequest } from './transferRouting'
import type { WarehouseTransferValues } from './transferRouting'
import { money } from '../orderShared'
import {
  dateTime, errorMessage, loadAllWarehouses, MutationModal, QueryError, useWarehousePagination, useWarehouseQuery,
  WarehouseHeading, warehouseOptions,
} from './warehouseUI'

const statusInfo: Record<string, { label: string; color: string }> = {
  UNREGISTERED: { label: 'Chưa tiếp nhận', color: 'default' },
  CREATED: { label: 'Đã tạo', color: 'blue' },
  IN_TRANSIT: { label: 'Đang luân chuyển', color: 'processing' },
  OUT_FOR_DELIVERY: { label: 'Đang giao', color: 'cyan' },
  DELIVERED: { label: 'Đã giao', color: 'success' },
  DELIVERY_FAILED: { label: 'Giao thất bại', color: 'error' },
  RETURNED: { label: 'Đã hoàn hàng', color: 'orange' },
  CANCELLED: { label: 'Đã hủy', color: 'default' },
}
export const statusOptions = Object.entries(statusInfo).map(([value, info]) => ({ value, label: info.label }))

export function StatusTag({ status }: { status: string }) {
  const info = statusInfo[status]
  return <Tag color={info?.color}>{info?.label ?? status}</Tag>
}

type ScanValues = Omit<ScanTrackingEventReq, 'request_key'>

function ScanDialog({ tracking, onClose, onSaved }: {
  tracking: ShipmentTrackingResponse; onClose: () => void; onSaved: () => void
}) {
  const canChangeWarehouse = tracking.destination_warehouse_id == null
  const warehouses = useWarehouseQuery(canChangeWarehouse ? loadAllWarehouses : null)
  const previous = useRef<ScanTrackingEventReq | undefined>(undefined)
  const allowed = shipmentScanStatuses(nextScanStatuses(tracking.current_status), tracking.next_warehouse_id, tracking.pending_receive_warehouse_id)
  const destinations = warehouseOptions(warehouses.data)

  return <MutationModal<ScanValues> title={'Quét hành trình · ' + tracking.tracking_code}
    initialValues={{ status_code: allowed[0] }} onClose={onClose} success="Đã ghi nhận sự kiện hành trình"
    okText="Ghi nhận"
    onSave={async values => {
      const body = scanRequest(values, previous.current, () =>
        Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join(''))
      previous.current = body
      await warehouseApi.scanTrackingEvent(tracking.shipment_id, body)
      onSaved()
    }}>
    <QueryError error={warehouses.error} retry={warehouses.reload} />
    <Form.Item name="status_code" label="Trạng thái hành trình" rules={[{ required: true }]}>
      <Select options={statusOptions.filter(option => allowed.includes(option.value))} />
    </Form.Item>
    {canChangeWarehouse && <>
      <Form.Item name="from_warehouse_id" label="Kho đi">
        <Select allowClear showSearch optionFilterProp="label" options={destinations} loading={warehouses.loading} />
      </Form.Item>
      <Form.Item name="warehouse_id" label="Kho đến">
        <Select allowClear showSearch optionFilterProp="label" options={destinations} loading={warehouses.loading} />
      </Form.Item>
    </>}
    <Form.Item noStyle shouldUpdate={(before, after) => before.status_code !== after.status_code}>
      {({ getFieldValue }) => {
        const failed = getFieldValue('status_code') === 'DELIVERY_FAILED'
        return <Form.Item name="note" label={failed ? 'Lý do giao thất bại' : 'Ghi chú'}
          rules={[{ required: failed, whitespace: true, max: 1000 }]}>
          <Input.TextArea rows={3} maxLength={1000} />
        </Form.Item>
      }}
    </Form.Item>
  </MutationModal>
}

function ContactDetails({ title, contact }: { title: string; contact: CustomerContact }) {
  return <Descriptions title={title} size="small" column={1} bordered items={[
    { key: 'name', label: 'Họ tên', children: contact.name },
    { key: 'phone', label: 'Điện thoại', children: contact.phone },
    { key: 'address', label: 'Địa chỉ', children: contact.address },
    ...(contact.addressNote ? [{ key: 'address-note', label: 'Ghi chú địa chỉ chi tiết', children: contact.addressNote }] : []),
  ]} />
}

function ReceiveWarehouseDialog({ operation, lockedReceiveWarehouseId, onClose, onSaved }: {
  operation: ShipmentOperation; lockedReceiveWarehouseId: number | null; onClose: () => void; onSaved: () => void
}) {
  const warehouses = useWarehouseQuery(loadAllWarehouses)
  const previous = useRef<WarehouseTransferRequest>()
  const options = warehouseOptions(warehouses.data)
  const pending = operation.pending_receive_warehouse
  if (pending && !options.some(option => option.value === pending.warehouse_id)) {
    options.push({ value: pending.warehouse_id, label: pending.warehouse_name })
  }

  return <MutationModal<WarehouseTransferValues> title="Tiếp nhận vào kho"
    initialValues={{ warehouse_id: lockedReceiveWarehouseId ?? undefined }} onClose={onClose}
    okText="Tiếp nhận" success="Đã tiếp nhận vận đơn vào kho"
    onSave={async values => {
      const body = warehouseTransferRequest({ ...values, warehouse_id: lockedReceiveWarehouseId ?? values.warehouse_id }, previous.current)
      previous.current = body
      await warehouseApi.receiveShipmentAtWarehouse(operation.shipment_id, body)
      onSaved()
    }}>
    <QueryError error={warehouses.error} retry={warehouses.reload} />
    <Form.Item name="warehouse_id" label="Kho tiếp nhận" rules={[{ required: true, message: 'Chọn kho tiếp nhận' }]}>
      <Select showSearch optionFilterProp="label" options={options} loading={warehouses.loading} disabled={lockedReceiveWarehouseId != null} />
    </Form.Item>
    <Form.Item name="note" label="Ghi chú" rules={[{ max: 500 }]}>
      <Input.TextArea rows={3} maxLength={500} />
    </Form.Item>
  </MutationModal>
}

const legProgress = {
  PLANNED: { text: 'Đã lên kế hoạch', step: 'wait' },
  IN_PROGRESS: { text: 'Đang trung chuyển', step: 'process' },
  COMPLETED: { text: 'Đã tiếp nhận', step: 'finish' },
} as const

function TransferRouteSteps({ legs, hasCurrentWarehouse }: { legs: TransferLeg[]; hasCurrentWarehouse: boolean }) {
  const [first] = legs
  return <Steps direction="vertical" size="small" items={[
    { title: first.from_warehouse_name || ('Kho #' + first.from_warehouse_id), description: 'Kho gửi',
      status: hasCurrentWarehouse ? 'finish' : 'wait' },
    ...legs.map((leg, index) => ({
      title: leg.to_warehouse_name || ('Kho #' + leg.to_warehouse_id),
      description: (index === legs.length - 1 ? 'Kho giao cuối' : 'Kho trung chuyển') + ' · ' + legProgress[leg.status].text,
      status: legProgress[leg.status].step,
    })),
  ]} />
}

function ParcelDrawer({ code, onClose, onChanged }: { code: string; onClose: () => void; onChanged: () => void }) {
  const { user } = useAuth()
  const { message } = App.useApp()
  const assignmentPath = parcelAssignmentPath(user)
  const [scanOpen, setScanOpen] = useState(false)
  const [receiveOpen, setReceiveOpen] = useState(false)
  const [planning, setPlanning] = useState(false)
  const loadDetail = useCallback((signal: AbortSignal) => warehouseApi.getCustomerParcel(code, signal), [code])
  const details = useWarehouseQuery(loadDetail)
  const operation = details.data?.operation
  const loadTracking = useCallback((signal: AbortSignal) => warehouseApi.getShipmentByTrackingCode(code, signal), [code])
  const timeline = useWarehouseQuery(operation ? loadTracking : null)
  const shipment = details.data?.customer.shipment
  const charges = shipment && shipmentCharges(shipment)
  const parcel = shipment?.parcel
  const tracking = timeline.data
  const currentWarehouse = tracking?.current_warehouse
  const pendingWarehouse = operation?.pending_receive_warehouse
  const actions = operation && warehouseRouteActions(operation, shipment?.pickupMethod, shipment?.dropOffWarehouseId)
  const legs = operation?.transfer_legs ?? []

  function refreshParcel() {
    details.reload()
    timeline.reload()
    onChanged()
  }

  async function planRoute() {
    if (!operation || !actions?.canPlanRoute || planning) return
    setPlanning(true)
    try {
      await warehouseApi.planShipmentRoute(operation.shipment_id)
      void message.success('Đã tính tuyến trung chuyển')
      refreshParcel()
    } catch (error) {
      void message.error(errorMessage(error))
    } finally {
      setPlanning(false)
    }
  }

  return <Drawer open title={'Vận đơn ' + code} width="min(740px, 100vw)" onClose={onClose}>
    <QueryError error={details.error} retry={details.reload} />
    {details.loading && <Spin />}
    {details.data && shipment && parcel && <div className="page-stack">
      <Space wrap>
        <StatusTag status={tracking?.current_status ?? parcelStatus(details.data)} />
        {tracking && shipmentScanStatuses(nextScanStatuses(tracking.current_status), tracking.next_warehouse_id,
          tracking.pending_receive_warehouse_id).length > 0 &&
          <Button type="primary" icon={<BarcodeOutlined />} onClick={() => setScanOpen(true)}>Quét hành trình</Button>}
        {assignmentPath && operation && operation.pending_receive_warehouse_id == null && nextScanStatuses(operation.current_status).length > 0 && <Link to={{
          pathname: assignmentPath, search: createSearchParams({ code }).toString(),
        }}><Button>Phân công Shipper</Button></Link>}
      </Space>
      {operation && actions && <section className="page-stack">
        <Typography.Title level={5}>Tuyến trung chuyển kho</Typography.Title>
        {pendingWarehouse && actions.canReceive
          ? <Alert type="warning" showIcon message={'Chờ tiếp nhận tại ' + pendingWarehouse.warehouse_name} />
          : <Typography.Text type="secondary">{actions.statusNote}</Typography.Text>}
        {legs.length > 0 ? <TransferRouteSteps legs={legs} hasCurrentWarehouse={operation.current_warehouse_id != null} />
          : operation.destination_warehouse_id != null &&
            <Typography.Text>Giao nội vùng{(currentWarehouse ?? operation.next_warehouse)
              ? ' · ' + (currentWarehouse ?? operation.next_warehouse)?.warehouse_name : ''}</Typography.Text>}
        <Space wrap>
          <Button loading={planning} disabled={!actions.canPlanRoute}
            onClick={() => void planRoute()}>Tính tuyến trung chuyển</Button>
          <Button type="primary" disabled={planning || !actions.canReceive} onClick={() => setReceiveOpen(true)}>Tiếp nhận vào kho</Button>
        </Space>
      </section>}
      <ContactDetails title="Người gửi" contact={shipment.sender} />
      <ContactDetails title="Người nhận" contact={shipment.recipient} />
      <LocationOverviewMap label="Bản đồ vị trí vận đơn" pins={[
        { label: 'Người gửi', latitude: shipment.sender.latitude, longitude: shipment.sender.longitude, color: 'blue' },
        { label: currentWarehouse ? 'Kho hiện tại · ' + currentWarehouse.warehouse_name : 'Kho hiện tại',
          latitude: currentWarehouse?.latitude, longitude: currentWarehouse?.longitude, color: 'orange' },
        { label: 'Người nhận', latitude: shipment.recipient.latitude, longitude: shipment.recipient.longitude, color: 'green' },
      ]} />
      <Descriptions title="Thông tin kiện hàng" bordered size="small" column={1} items={[
        { key: 'weight', label: 'Khối lượng', children: parcel.weightKg + ' kg' },
        { key: 'size', label: 'Dài × rộng × cao', children: [parcel.lengthCm, parcel.widthCm, parcel.heightCm].join(' × ') + ' cm' },
        { key: 'created', label: 'Ngày tạo', children: dateTime(shipment.createdAt) },
        { key: 'warehouse', label: 'Kho hiện tại', children: tracking?.current_warehouse?.warehouse_name ?? operation?.current_warehouse_id ?? '—' },
        { key: 'note', label: 'Ghi chú', children: shipment.note || '—' },
      ]} />
      {charges && <Descriptions title="Cước và thu hộ" bordered size="small" column={1} items={[
        { key: 'fee', label: 'Phí vận chuyển', children: money(charges.shippingFee) },
        { key: 'payer', label: 'Người trả cước', children: charges.payerLabel },
        { key: 'cod', label: 'Tiền thu hộ (COD)', children: money(charges.codAmount) },
        { key: 'collect', label: 'Tổng thu người nhận', children: <strong>{money(charges.recipientCollectAmount)}</strong> },
      ]} />}
      <section>
        <Typography.Title level={5}>Hàng hóa</Typography.Title>
        <Table rowKey="itemId" size="small" pagination={false} dataSource={shipment.items ?? []} scroll={{ x: 510 }} columns={[
          { title: 'Tên hàng', dataIndex: 'name' }, { title: 'Danh mục', dataIndex: 'category' },
          { title: 'Số lượng', dataIndex: 'quantity', align: 'right' },
          { title: 'Giá trị khai báo', dataIndex: 'declaredValue', align: 'right',
            render: (value: number) => value.toLocaleString('vi-VN') + ' ₫' },
          { title: 'Ghi chú', dataIndex: 'note', render: (note: string | null) => note || '—' },
        ]} />
      </section>
      <section>
        <Typography.Title level={5}>Hành trình</Typography.Title>
        <QueryError error={timeline.error} retry={timeline.reload} />
        {timeline.loading && <Spin />}
        {!timeline.loading && !timeline.error && (tracking?.events.length ?
          <Timeline items={tracking.events.map(event => ({
            key: event.event_id,
            children: <Space direction="vertical" size={2}>
              <Typography.Text strong>{event.status_name}</Typography.Text>
              {event.note && <Typography.Text>{event.note}</Typography.Text>}
              {(event.from_warehouse_id || event.warehouse_id) &&
                <Typography.Text type="secondary">{[
                  event.from_warehouse_id && 'Kho đi #' + event.from_warehouse_id,
                  event.warehouse_id && 'Kho đến #' + event.warehouse_id,
                ].filter(Boolean).join(' · ')}</Typography.Text>}
              <Typography.Text type="secondary">{dateTime(event.scanned_at)} · Người quét #{event.scanned_by}</Typography.Text>
            </Space>,
          }))} /> : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chưa có sự kiện hành trình" />)}
      </section>
    </div>}
    {scanOpen && tracking && <ScanDialog tracking={tracking} onClose={() => setScanOpen(false)} onSaved={() => {
      setScanOpen(false)
      refreshParcel()
    }} />}
    {receiveOpen && operation && actions?.canReceive && <ReceiveWarehouseDialog operation={operation}
      lockedReceiveWarehouseId={actions.lockedReceiveWarehouseId}
      onClose={() => setReceiveOpen(false)} onSaved={() => {
        setReceiveOpen(false)
        refreshParcel()
      }} />}
  </Drawer>
}

export default function ParcelsPage() {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<string>()
  const [params, setParams] = useSearchParams()
  const code = params.get('code') || undefined
  function setCode(value?: string) {
    const next = new URLSearchParams(params)
    if (value) next.set('code', value)
    else next.delete('code')
    setParams(next, { replace: true })
  }
  const { query, pagination, reset } = useWarehousePagination()
  const loadPage = useCallback(async (signal: AbortSignal) => {
    const result = await warehouseApi.listCustomerParcels({ ...query, q: search || undefined }, signal)
    return { rows: result.items.map(parcelListRow), total: result.pagination.total }
  }, [query, search])
  const loadFiltered = useCallback((signal: AbortSignal) =>
    findParcelsByStatus(page => warehouseApi.listCustomerParcels({ page, limit: 100, q: search || undefined }, signal), status!),
  [search, status])
  const paged = useWarehouseQuery(status ? null : loadPage)
  const filtered = useWarehouseQuery(status ? loadFiltered : null)
  const parcels = status ? filtered : paged
  const offset = (query.page - 1) * query.limit
  const rows = status ? filtered.data?.slice(offset, offset + query.limit) : paged.data?.rows
  const total = status ? filtered.data?.length : paged.data?.total

  const columns: TableColumnsType<ParcelListRow> = [
    { title: 'Mã vận đơn', dataIndex: 'code', width: 185, render: (value: string) => <Typography.Text copyable>{value}</Typography.Text> },
    { title: 'Người gửi', dataIndex: 'sender' },
    { title: 'Người nhận', dataIndex: 'recipient' },
    { title: 'Trạng thái', dataIndex: 'status', width: 170, render: (value: string) => <StatusTag status={value} /> },
    { title: 'Ngày tạo', dataIndex: 'createdAt', width: 175, render: dateTime },
    { title: 'Thao tác', width: 110, render: (_, row) => <Button onClick={() => setCode(row.code)}>Chi tiết</Button> },
  ]
  return <div className="page-stack">
    <WarehouseHeading title="Vận đơn & Quét hành trình" />
    <Card className="content-card" bordered={false} title="Tra cứu theo mã vận đơn">
      <Input.Search aria-label="Mã vận đơn" placeholder="Nhập mã vận đơn" maxLength={100} allowClear enterButton="Tra cứu"
        onSearch={value => { if (value.trim()) setCode(value.trim()) }} />
    </Card>
    <Card className="table-card" bordered={false}>
      <div className="table-toolbar">
        <Input.Search aria-label="Tìm vận đơn" placeholder="Tìm trong danh sách vận đơn" className="search-input" allowClear
          onSearch={value => { setSearch(value.trim()); reset() }} />
        <Select aria-label="Trạng thái vận đơn" placeholder="Trạng thái vận đơn" allowClear style={{ width: 190 }}
          options={statusOptions} value={status} onChange={value => { setStatus(value); reset() }} />
      </div>
      <QueryError error={parcels.error} retry={parcels.reload} />
      <Table rowKey="code" columns={columns} dataSource={rows}
        loading={parcels.loading} pagination={pagination(total)} scroll={{ x: 890 }} />
    </Card>
    {code && <ParcelDrawer key={code} code={code} onClose={() => setCode(undefined)} onChanged={() => { if (status) reset(); parcels.reload() }} />}
  </div>
}

