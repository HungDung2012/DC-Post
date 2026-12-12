import { useCallback, useState } from 'react'
import { Button, Card, Form, Input, InputNumber, Select, Space, Switch, Table, Tag } from 'antd'
import type { TableColumnsType } from 'antd'
import { EditOutlined, PlusOutlined, TeamOutlined } from '@ant-design/icons'
import warehouseApi from '../../api/warehouseClient'
import { useAuth } from '../../auth/AuthContext'
import { LocationPickerMap } from '../../components/LocationPickerMap'
import { parseCoordinates } from '../../components/locationPicker'
import type { Warehouse, WarehouseReq } from '../../types/warehouse'
import { integerIdRule, loadAllWarehouses, MutationModal, QueryError, useWarehousePagination, useWarehouseQuery, WarehouseHeading } from './warehouseUI'

type WarehouseDialog = { kind: 'edit'; warehouse?: Warehouse } | { kind: 'staff'; warehouse: Warehouse }
type StaffForm = { action: 'assign' | 'remove'; user_id: number }
const warehouseTypes = [
  { value: 'BRANCH', label: 'Bưu cục / Kho nhánh' },
  { value: 'HUB', label: 'Kho trung chuyển' },
]

export default function WarehousesPage() {
  const { isAdmin } = useAuth()
  const { query, pagination, reset } = useWarehousePagination()
  const [dialog, setDialog] = useState<WarehouseDialog>()
  const load = useCallback((signal: AbortSignal) => warehouseApi.listWarehouses(query, signal), [query])
  const warehouses = useWarehouseQuery(load)
  const columns: TableColumnsType<Warehouse> = [
    { title: 'Mã kho', dataIndex: 'warehouse_id', width: 100 },
    { title: 'Tên kho / bưu cục', dataIndex: 'warehouse_name' },
    { title: 'Địa chỉ', dataIndex: 'address', render: (address: string, warehouse) => <Space direction="vertical" size={2}>
      <span>{address}</span>
      {warehouse.address_note && <span className="muted">{warehouse.address_note}</span>}
      {parseCoordinates(warehouse.latitude, warehouse.longitude) && <Tag color="blue">Đã ghim trên bản đồ</Tag>}
    </Space> },
    { title: 'Loại kho', dataIndex: 'warehouse_type', width: 180,
      render: (type: Warehouse['warehouse_type']) => type === 'HUB'
        ? <Tag color="purple">Kho trung chuyển</Tag>
        : <Tag color="blue">Bưu cục / Kho nhánh</Tag> },
    { title: 'Khu vực', dataIndex: 'region_code', width: 105, render: (region: string) => region || '—' },
    { title: 'Điểm gửi hàng', dataIndex: 'is_drop_off', width: 150,
      render: (dropOff: boolean) => <Tag color={dropOff ? 'success' : 'default'}>{dropOff ? 'Có' : 'Không'}</Tag> },
  ]
  if (isAdmin) columns.push({
    title: 'Thao tác', width: 240, render: (_, warehouse) => <Space wrap>
      <Button icon={<EditOutlined />} onClick={() => setDialog({ kind: 'edit', warehouse })}>Sửa</Button>
      <Button icon={<TeamOutlined />} onClick={() => setDialog({ kind: 'staff', warehouse })}>Nhân viên</Button>
    </Space>,
  })

  const editing = dialog?.kind === 'edit' ? dialog.warehouse : undefined

  return <div className="page-stack">
    <WarehouseHeading title="Kho & Bưu cục" actions={isAdmin &&
      <Button type="primary" icon={<PlusOutlined />} onClick={() => setDialog({ kind: 'edit' })}>Thêm kho</Button>} />
    <Card className="table-card" bordered={false}>
      <QueryError error={warehouses.error} retry={warehouses.reload} />
      <Table rowKey="warehouse_id" columns={columns} dataSource={warehouses.data?.items}
        loading={warehouses.loading} scroll={{ x: isAdmin ? 1105 : 885 }}
        pagination={pagination(warehouses.data?.meta.total_items)} />
    </Card>

    {isAdmin && dialog?.kind === 'edit' && <MutationModal<WarehouseReq>
      title={editing ? 'Cập nhật kho' : 'Thêm kho'} initialValues={{ is_drop_off: false, warehouse_type: 'BRANCH', ...editing }}
      onClose={() => setDialog(undefined)} success="Đã lưu thông tin kho"
      onSave={async values => {
        const body: WarehouseReq = {
          warehouse_name: values.warehouse_name.trim(), address: values.address.trim(), is_drop_off: values.is_drop_off,
          latitude: values.latitude ?? null, longitude: values.longitude ?? null,
          address_note: values.address_note?.trim() ?? '',
          warehouse_type: values.warehouse_type,
          region_code: values.region_code?.trim() ?? '',
          parent_hub_id: values.warehouse_type === 'BRANCH' ? values.parent_hub_id ?? null : null,
        }
        if (editing) await warehouseApi.updateWarehouse(editing.warehouse_id, body)
        else {
          await warehouseApi.createWarehouse(body)
          reset()
        }
        warehouses.reload()
      }}>
      <Form.Item name="warehouse_name" label="Tên kho / bưu cục" rules={[{ required: true, whitespace: true, max: 255 }]}>
        <Input maxLength={255} />
      </Form.Item>
      <Form.Item name="address" label="Địa chỉ" rules={[{ required: true, whitespace: true, max: 255 }]}>
        <Input.TextArea rows={2} maxLength={255} />
      </Form.Item>
      <Form.Item name="address_note" label="Ghi chú địa chỉ chi tiết" rules={[{ max: 500 }]}>
        <Input.TextArea rows={2} maxLength={500} placeholder="Số nhà, ngõ/ngách, tầng/tòa nhà, hướng dẫn tìm đường..." />
      </Form.Item>
      <WarehouseLocationFields />
      <WarehouseTopologyFields warehouseID={editing?.warehouse_id} />
      <Form.Item name="is_drop_off" label="Điểm gửi hàng" valuePropName="checked"><Switch /></Form.Item>
    </MutationModal>}

    {isAdmin && dialog?.kind === 'staff' && <MutationModal<StaffForm>
      title={'Nhân viên kho · ' + dialog.warehouse.warehouse_name}
      initialValues={{ action: 'assign' }} onClose={() => setDialog(undefined)} success="Đã cập nhật phân công nhân viên"
      okText="Xác nhận"
      onSave={({ action, user_id }) => action === 'assign'
        ? warehouseApi.assignStaff(dialog.warehouse.warehouse_id, { user_id })
        : warehouseApi.removeStaff(dialog.warehouse.warehouse_id, user_id)}>
      <Form.Item name="action" label="Thao tác" rules={[{ required: true }]}>
        <Select options={[{ value: 'assign', label: 'Phân công nhân viên' }, { value: 'remove', label: 'Gỡ nhân viên khỏi kho' }]} />
      </Form.Item>
      <Form.Item name="user_id" label="ID tài khoản nhân viên" rules={[integerIdRule]}>
        <InputNumber min={1} max={2147483647} precision={0} style={{ width: '100%' }} />
      </Form.Item>
    </MutationModal>}
  </div>
}

function WarehouseTopologyFields({ warehouseID }: { warehouseID?: number }) {
  const type = Form.useWatch<WarehouseReq['warehouse_type']>('warehouse_type')
  const hubs = useWarehouseQuery(type === 'BRANCH' ? loadAllWarehouses : null)
  const options = hubs.data?.filter(wh => wh.warehouse_type === 'HUB' && wh.warehouse_id !== warehouseID)
    .map(wh => ({ value: wh.warehouse_id, label: wh.warehouse_name + ' · ' + wh.address }))

  return <>
    <Form.Item name="warehouse_type" label="Loại kho" rules={[{ required: true }]}>
      <Select options={warehouseTypes} />
    </Form.Item>
    <Form.Item name="region_code" label="Mã khu vực" rules={[{ max: 64 }]}>
      <Input maxLength={64} placeholder="HN, HCM, DN" />
    </Form.Item>
    {type === 'BRANCH' && <>
      <QueryError error={hubs.error} retry={hubs.reload} />
      <Form.Item name="parent_hub_id" label="Kho trung chuyển cấp trên">
        <Select allowClear showSearch optionFilterProp="label" options={options} loading={hubs.loading} />
      </Form.Item>
    </>}
  </>
}

function WarehouseLocationFields() {
  const form = Form.useFormInstance<WarehouseReq>()
  const latitude = Form.useWatch('latitude', form)
  const longitude = Form.useWatch('longitude', form)

  return <>
    <Form.Item name="latitude" hidden><InputNumber /></Form.Item>
    <Form.Item name="longitude" hidden><InputNumber /></Form.Item>
    <Form.Item label="Vị trí kho trên bản đồ">
      <LocationPickerMap pin={parseCoordinates(latitude, longitude)}
        onAddressChange={address => form.setFieldValue('address', address)}
        onPinChange={pin => form.setFieldsValue({
          latitude: pin?.latitude ?? null,
          longitude: pin?.longitude ?? null,
        })} />
    </Form.Item>
  </>
}

