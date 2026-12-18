import { useCallback, useRef, useState } from 'react'
import { App, Button, Card, DatePicker, Empty, Form, Input, Select, Space, Table, Tabs, Typography } from 'antd'
import type { TableColumnsType } from 'antd'
import type { Dayjs } from 'dayjs'
import { createSearchParams, Link } from 'react-router-dom'
import warehouseApi from '../../api/warehouseClient'
import type { InventoryMode, WarehouseEvent, WarehouseEventQuery, WarehouseInventoryParcel, WarehouseTransferRequest } from '../../types/warehouse'
import { StatusTag } from './ParcelsPage'
import { warehouseTransferRequest } from './transferRouting'
import { errorMessage, loadAllWarehouses, QueryError, useWarehousePagination, useWarehouseQuery, WarehouseHeading } from './warehouseUI'

const kilos = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 })
const eventTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' })

function ParcelInventory({ warehouseId, mode, parcelPath }: {
  warehouseId: number
  mode: InventoryMode
  parcelPath: string
}) {
  const { message } = App.useApp()
  const [search, setSearch] = useState('')
  const [receiving, setReceiving] = useState<number>()
  const requests = useRef(new Map<number, WarehouseTransferRequest>())
  const { query, pagination, reset } = useWarehousePagination()
  const load = useCallback((signal: AbortSignal) =>
    warehouseApi.listWarehouseInventory(warehouseId, { ...query, mode, search }, signal), [warehouseId, query, mode, search])
  const parcels = useWarehouseQuery(load)

  async function receive(row: WarehouseInventoryParcel) {
    const { shipment_id: id, pending_receive_warehouse_id: target } = row.operation
    if (receiving !== undefined || target !== warehouseId) return
    const request = warehouseTransferRequest({ warehouse_id: warehouseId }, requests.current.get(id))
    requests.current.set(id, request)
    setReceiving(id)
    try {
      await warehouseApi.receiveShipmentAtWarehouse(id, request)
      requests.current.delete(id)
      void message.success('Đã tiếp nhận vận đơn vào kho')
      reset()
      parcels.reload()
    } catch (error) {
      void message.error(errorMessage(error))
    } finally {
      setReceiving(undefined)
    }
  }

  const columns: TableColumnsType<WarehouseInventoryParcel> = [
    { title: 'Mã vận đơn', width: 190, render: (_, { operation }) =>
      <Link to={{ pathname: parcelPath, search: createSearchParams({ code: operation.tracking_code }).toString() }}>
        {operation.tracking_code}
      </Link> },
    { title: 'Hàng hóa của khách', render: (_, { customer }) =>
      customer.shipment.items?.length
        ? <Space direction="vertical" size={2}>{customer.shipment.items.map(item =>
          <Typography.Text key={item.itemId}>{item.name} × {item.quantity}</Typography.Text>)}</Space>
        : '—' },
    { title: 'Khối lượng', width: 120, render: (_, { customer }) => {
      const weight = customer.shipment.parcel?.weightKg
      return weight == null ? '—' : kilos.format(weight) + ' kg'
    } },
    { title: 'Trạng thái', width: 155, render: (_, { operation }) => <StatusTag status={operation.current_status} /> },
    { title: 'Kho kế tiếp', width: 180, render: (_, { operation }) => operation.next_warehouse_name || '—' },
  ]
  if (mode === 'pending_receive') {
    columns.push({ title: 'Thao tác', width: 175, render: (_, row) =>
      <Button type="primary" loading={receiving === row.operation.shipment_id}
        disabled={receiving !== undefined && receiving !== row.operation.shipment_id}
        onClick={() => void receive(row)}>Tiếp nhận vào kho</Button> })
  }

  return <>
    <div className="table-toolbar">
      <Input.Search aria-label="Tìm theo mã vận đơn, tên hàng hóa hoặc người nhận"
        placeholder="Mã vận đơn, tên hàng hóa hoặc người nhận" className="search-input" allowClear
        onSearch={value => { setSearch(value.trim()); reset() }} />
    </div>
    <QueryError error={parcels.error} retry={parcels.reload} />
    {!parcels.error && <Table rowKey={row => row.operation.shipment_id} columns={columns} dataSource={parcels.data?.items}
      loading={parcels.loading} pagination={pagination(parcels.data?.meta.total_items)}
      scroll={{ x: mode === 'pending_receive' ? 1040 : 865 }}
      locale={{ emptyText: mode === 'stored' ? 'Không có hàng đang lưu tại kho' : 'Không có hàng chờ tiếp nhận' }} />}
  </>
}

const eventColumns: TableColumnsType<WarehouseEvent> = [
  { title: 'Thời gian', dataIndex: 'scanned_at', width: 170, render: value => eventTime.format(new Date(value)) },
  { title: 'Kho', dataIndex: 'warehouse_name' },
  { title: 'Mã vận đơn', dataIndex: 'tracking_code', width: 170 },
  { title: 'Trạng thái', width: 155, render: (_, event) => <StatusTag status={event.status_code} /> },
  { title: 'Ghi chú', dataIndex: 'note', render: value => value || '—' },
  { title: 'Người quét', dataIndex: 'scanned_by', width: 120, render: value => value > 0 ? '#' + value : '—' },
]

function WarehouseHistory({ warehouseId }: { warehouseId: number }) {
  const [filters, setFilters] = useState<WarehouseEventQuery>({})
  const { query, pagination, reset } = useWarehousePagination()
  const load = useCallback((signal: AbortSignal) =>
    warehouseApi.listWarehouseEvents(warehouseId, { ...query, ...filters }, signal), [warehouseId, query, filters])
  const events = useWarehouseQuery(load)

  return <>
    <Form layout="inline" className="table-toolbar"
      onFinish={({ code, from, to }: { code?: string; from?: Dayjs; to?: Dayjs }) => {
        setFilters({ tracking_code: code?.trim(), from_date: from?.format('YYYY-MM-DD'), to_date: to?.format('YYYY-MM-DD') })
        reset()
      }}>
      <Form.Item name="code" label="Mã vận đơn"><Input allowClear /></Form.Item>
      <Form.Item name="from" label="Từ ngày"><DatePicker format="DD/MM/YYYY" /></Form.Item>
      <Form.Item name="to" label="Đến ngày" dependencies={['from']} rules={[({ getFieldValue }) => ({
        validator(_, value?: Dayjs) {
          const from: Dayjs | undefined = getFieldValue('from')
          return value && from && value.isBefore(from, 'day')
            ? Promise.reject(new Error('Ngày kết thúc phải từ ngày bắt đầu trở đi'))
            : Promise.resolve()
        },
      })]}><DatePicker format="DD/MM/YYYY" /></Form.Item>
      <Button type="primary" htmlType="submit">Lọc lịch sử</Button>
    </Form>
    <QueryError error={events.error} retry={events.reload} />
    {!events.error && <Table rowKey="event_id" columns={eventColumns} dataSource={events.data?.items} loading={events.loading}
      pagination={pagination(events.data?.meta.total_items)} scroll={{ x: 900 }}
      locale={{ emptyText: 'Không có lịch sử qua kho phù hợp' }} />}
  </>
}

export default function InventoryPage({ parcelPath = '/parcels' }: { parcelPath?: string }) {
  const warehouses = useWarehouseQuery(loadAllWarehouses)
  const [selectedId, setSelectedId] = useState<number>()
  const [tab, setTab] = useState<InventoryMode | 'history'>('stored')
  const warehouseId = selectedId ?? (warehouses.data?.length === 1 ? warehouses.data[0].warehouse_id : undefined)

  return <section className="page-stack">
    <WarehouseHeading title="Tồn kho tại kho" />
    <Card className="table-card" bordered={false}>
      <Form layout="vertical">
        <Form.Item label="Kho / Bưu cục" htmlFor="inventory-warehouse">
          <Select id="inventory-warehouse" placeholder="Chọn kho hoặc bưu cục" loading={warehouses.loading}
            showSearch optionFilterProp="label" value={warehouseId} onChange={setSelectedId}
            style={{ width: '100%', maxWidth: 360 }}
            options={warehouses.data?.map(warehouse => ({ value: warehouse.warehouse_id, label: warehouse.warehouse_name }))} />
        </Form.Item>
      </Form>
      <QueryError error={warehouses.error} retry={warehouses.reload} />
      <Tabs activeKey={tab} onChange={key => setTab(key as typeof tab)} items={[
        { key: 'stored', label: 'Hàng đang lưu tại kho' },
        { key: 'pending_receive', label: 'Chờ tiếp nhận vào kho' },
        { key: 'history', label: 'Lịch sử qua kho' },
      ].map(item => ({
        ...item,
        children: item.key !== tab ? undefined : !warehouseId
          ? <Empty description="Chọn kho hoặc bưu cục để xem hàng và lịch sử qua kho" />
          : tab === 'history'
            ? <WarehouseHistory key={warehouseId} warehouseId={warehouseId} />
            : <ParcelInventory key={warehouseId + ':' + tab} warehouseId={warehouseId} mode={tab} parcelPath={parcelPath} />,
      }))} />
    </Card>
  </section>
}
