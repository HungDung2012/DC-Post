import { useCallback, useState } from 'react'
import { ReloadOutlined } from '@ant-design/icons'
import { App, Button, Card, Input, Modal, Select, Space, Table, Tabs, Tag, Typography } from 'antd'
import type { TableColumnsType } from 'antd'
import { useSearchParams } from 'react-router-dom'
import api from '../api/client'
import warehouseApi, { WarehouseApiError } from '../api/warehouseClient'
import type { CustomerParcel, ParcelAssignmentStatus, ShipmentOperation } from '../types/warehouse'
import { StatusTag, statusOptions } from './warehouse/ParcelsPage'
import { dateTime, QueryError, useWarehouseQuery, WarehouseHeading } from './warehouse/warehouseUI'

type Shipper = { user_id: number; full_name: string; area: string }
type AssignmentFilter = ParcelAssignmentStatus | 'ALL'

const assignmentInfo = {
  UNASSIGNED: { label: 'Chờ phân công', color: 'default' },
  PENDING_ACCEPTANCE: { label: 'Chờ Shipper xác nhận', color: 'gold' },
  MANUAL_REQUIRED: { label: 'Cần phân công thủ công', color: 'red' },
  ACCEPTED: { label: 'Đã phân công', color: 'green' },
} satisfies Record<ParcelAssignmentStatus, { label: string; color: string }>

const tabs = [
  { key: 'ALL', label: 'Tất cả' },
  ...Object.entries(assignmentInfo).map(([key, { label }]) => ({ key, label })),
]
const terminalStatuses = new Set(['DELIVERED', 'RETURNED', 'CANCELLED'])

async function loadActiveShippers(signal: AbortSignal) {
  const response = await api.get<{ data: Shipper[] }>('/staff/shippers', { signal })
  return response.data.data
}

function AssignmentTag({ operation }: { operation: ShipmentOperation | null }) {
  if (!operation) return <Tag>Chưa tiếp nhận</Tag>
  if (operation.pending_receive_warehouse_id != null) return <Tag color="orange">Chờ kho tiếp nhận</Tag>
  const info = assignmentInfo[operation.assignment_status ?? (operation.shipper_id ? 'ACCEPTED' : 'UNASSIGNED')]
  return <Tag color={info.color}>{info.label}</Tag>
}

function assignable(parcel: CustomerParcel): boolean {
  return parcel.operation !== null
    && parcel.operation.pending_receive_warehouse_id == null
    && !terminalStatuses.has(parcel.operation.current_status)
}

export default function ParcelAssignment() {
  const { message } = App.useApp()
  const [params, setParams] = useSearchParams()
  const code = params.get('code') ?? ''
  const [page, setPage] = useState(1)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<AssignmentFilter>('ALL')
  const [parcelStatus, setParcelStatus] = useState<string>()
  const [manualCode, setManualCode] = useState<string>()
  const [shipperID, setShipperID] = useState<number>()
  const [busy, setBusy] = useState<{ code: string; action: 'auto' | 'manual' }>()
  const shippers = useWarehouseQuery(loadActiveShippers)
  const list = useCallback((signal: AbortSignal) => warehouseApi.listCustomerParcels({
    page, limit: 100, q: query || undefined, status: parcelStatus, assignment_status: filter === 'ALL' ? undefined : filter,
  }, signal), [page, query, filter, parcelStatus])
  const parcels = useWarehouseQuery(list)
  const listedParcel = parcels.data?.items.find(parcel => parcel.customer.shipment.trackingCode === code)
  const getDetail = useCallback((signal: AbortSignal) => warehouseApi.getCustomerParcel(code, signal), [code])
  const detail = useWarehouseQuery(code && !listedParcel ? getDetail : null)
  const selected = listedParcel ?? (detail.data?.customer.shipment.trackingCode === code ? detail.data : undefined)
  const options = (parcels.data?.items ?? []).filter(assignable)
  if (selected && !listedParcel && assignable(selected)) options.unshift(selected)

  const selectCode = (value?: string) => {
    setParams(value ? { code: value } : {}, { replace: true })
  }
  const search = (value: string) => {
    setPage(1)
    setQuery(value.trim())
  }
  const refresh = () => {
    parcels.reload()
    detail.reload()
  }
  const openManual = (parcel: CustomerParcel) => {
    setShipperID(parcel.operation?.shipper_id ?? undefined)
    setManualCode(parcel.customer.shipment.trackingCode)
  }
  const submit = async (trackingCode: string, shipper?: number) => {
    if (busy) return
    setBusy({ code: trackingCode, action: shipper === undefined ? 'auto' : 'manual' })
    try {
      if (shipper === undefined) {
        const operation = await warehouseApi.autoAssignCustomerParcel(trackingCode)
        if (operation.assignment_status === 'MANUAL_REQUIRED') {
          void message.warning('Chưa có Shipper phù hợp. Vui lòng phân công thủ công.')
        } else {
          void message.success('Kiện hàng đang chờ Shipper xác nhận.')
        }
      } else {
        await warehouseApi.manualAssignCustomerParcel(trackingCode, shipper)
        void message.success('Đã phân công Shipper cho kiện hàng.')
        setManualCode(undefined)
      }
      setPage(1)
      refresh()
    } catch (error) {
      const status = error instanceof WarehouseApiError ? error.status : 0
      const messages: Record<number, string> = {
        400: 'Thông tin phân công chưa hợp lệ.',
        403: 'Bạn không có quyền phân công kiện hàng hoặc Shipper đã ngừng hoạt động.',
        404: 'Không tìm thấy kiện hàng hoặc Shipper.',
        409: 'Không thể phân công kiện hàng ở trạng thái hiện tại.',
        422: 'Không thể phân công kiện hàng ở trạng thái hiện tại.',
      }
      void message.error(messages[status] ?? 'Chưa thể phân công. Vui lòng thử lại.')
    } finally {
      setBusy(undefined)
    }
  }

  const actions = (parcel?: CustomerParcel) => {
    const trackingCode = parcel?.customer.shipment.trackingCode
    const disabled = !!busy || !parcel || !assignable(parcel)
    return <Space wrap>
      <Button type="primary" disabled={disabled} loading={busy?.code === trackingCode && busy?.action === 'auto'}
        onClick={() => trackingCode && void submit(trackingCode)}>Tự động đề xuất Shipper</Button>
      <Button disabled={disabled} onClick={() => parcel && openManual(parcel)}>Phân công thủ công</Button>
    </Space>
  }
  const shipperName = (id: number) => shippers.data?.find(shipper => shipper.user_id === id)?.full_name ?? '#' + id
  const columns: TableColumnsType<CustomerParcel> = [
    { title: 'Mã kiện hàng', width: 150, render: (_, row) => {
      const trackingCode = row.customer.shipment.trackingCode
      return <Button type="link" style={{ paddingInline: 0 }} onClick={() => selectCode(trackingCode)}>{trackingCode}</Button>
    } },
    { title: 'Người nhận', width: 160, render: (_, row) => row.customer.shipment.recipient.name || '—' },
    { title: 'Trạng thái', width: 155, render: (_, row) => <StatusTag status={row.operation?.current_status ?? 'UNREGISTERED'} /> },
    { title: 'Phân công', width: 230, render: (_, row) => {
      const operation = row.operation
      const offered = operation?.offered_shipper_id
      const assigned = operation?.shipper_id
      return <Space direction="vertical" size={2}>
        <AssignmentTag operation={operation} />
        {offered && <Typography.Text title={operation?.offered_at ? dateTime(operation.offered_at) : undefined}
          type="secondary">Đề xuất {shipperName(offered)}</Typography.Text>}
        {assigned && <Typography.Text type="secondary">Đã giao cho {shipperName(assigned)}</Typography.Text>}
      </Space>
    } },
    { title: 'Thao tác', width: 350, render: (_, row) => assignable(row) ? actions(row) : '—' },
  ]
  const shipperOptions = shippers.data?.map(shipper => ({
    value: shipper.user_id,
    label: shipper.area ? shipper.full_name + ' · ' + shipper.area : shipper.full_name,
  }))

  return <div className="page-stack">
    <WarehouseHeading title="Phân công kiện hàng" actions={<Button icon={<ReloadOutlined />} onClick={() => {
      refresh()
      shippers.reload()
    }}>Làm mới</Button>} />
    <Card>
      <QueryError error={detail.error} retry={detail.reload} />
      <Space wrap align="start">
        <Select aria-label="Mã kiện hàng" placeholder="Chọn hoặc tìm mã kiện hàng"
          showSearch allowClear optionFilterProp="label" optionLabelProp="value"
          style={{ width: 290, maxWidth: '100%' }} value={code || undefined} onChange={selectCode}
          loading={parcels.loading || detail.loading}
          options={options.map(parcel => {
            const shipment = parcel.customer.shipment
            return { value: shipment.trackingCode, label: shipment.trackingCode + ' · ' + shipment.recipient.name, operation: parcel.operation }
          })}
          optionRender={({ data }) => <Space wrap>
            <span>{data.label}</span>
            <StatusTag status={data.operation?.current_status ?? 'UNREGISTERED'} />
            <AssignmentTag operation={data.operation} />
          </Space>} />
        {actions(selected)}
      </Space>
    </Card>
    <Card>
      <Tabs activeKey={filter} items={tabs} onChange={value => { setFilter(value as AssignmentFilter); setPage(1) }} />
      <Space wrap style={{ marginBottom: 16 }}>
        <Input.Search allowClear aria-label="Tìm kiện hàng" placeholder="Tìm mã kiện hàng hoặc người nhận"
          onSearch={search} style={{ width: 300, maxWidth: '100%' }} />
        <Select allowClear aria-label="Trạng thái kiện hàng" placeholder="Trạng thái kiện hàng"
          options={statusOptions} value={parcelStatus} style={{ width: 190 }}
          onChange={value => { setParcelStatus(value); setPage(1) }} />
      </Space>
      <QueryError error={parcels.error} retry={parcels.reload} />
      <Table rowKey={row => row.customer.shipment.trackingCode} columns={columns}
        dataSource={parcels.data?.items ?? []} loading={parcels.loading} scroll={{ x: 1045 }}
        pagination={{ current: page, pageSize: 100, total: parcels.data?.pagination.total, showSizeChanger: false, onChange: setPage }} />
    </Card>
    <Modal open={manualCode !== undefined} title={'Phân công thủ công · ' + (manualCode ?? '')}
      onCancel={() => { if (!busy) setManualCode(undefined) }}
      onOk={() => { if (manualCode && shipperID) void submit(manualCode, shipperID) }}
      okText="Phân công" cancelText="Hủy" confirmLoading={busy?.action === 'manual'}
      okButtonProps={{ disabled: !shipperOptions?.some(option => option.value === shipperID) }}>
      <QueryError error={shippers.error ? 'Không tải được danh sách Shipper.' : undefined} retry={shippers.reload} />
      <Select aria-label="Shipper" placeholder="Chọn Shipper đang hoạt động" style={{ width: '100%' }}
        showSearch optionFilterProp="label" options={shipperOptions} loading={shippers.loading}
        value={shipperID} onChange={setShipperID} />
    </Modal>
  </div>
}
