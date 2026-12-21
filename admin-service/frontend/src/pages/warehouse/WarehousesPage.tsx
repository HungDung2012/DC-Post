import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Button, Card, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, Tag, message } from 'antd'
import type { TableColumnsType } from 'antd'
import { DeleteOutlined, EditOutlined, PlusOutlined, TeamOutlined } from '@ant-design/icons'
import adminApi from '../../api/client'
import warehouseApi from '../../api/warehouseClient'
import { useAuth } from '../../auth/AuthContext'
import { roleLabels } from '../../auth/roles'
import { LocationPickerMap } from '../../components/LocationPickerMap'
import { parseCoordinates } from '../../components/locationPicker'
import type { Warehouse, WarehouseReq } from '../../types/warehouse'
import { loadAllWarehouses, MutationModal, QueryError, useWarehousePagination, useWarehouseQuery, WarehouseHeading } from './warehouseUI'

type WarehouseDialog = { kind: 'edit'; warehouse?: Warehouse } | { kind: 'staff'; warehouse: Warehouse }
type StaffAccount = {
  user_id: number
  full_name: string
  email: string
  status?: string
  roles?: { role_id: number; role_name: string }[]
}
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

    {isAdmin && dialog?.kind === 'staff' && <WarehouseStaffModal
      warehouse={dialog.warehouse}
      onClose={() => setDialog(undefined)} />}
  </div>
}

function WarehouseStaffModal({ warehouse, onClose }: { warehouse: Warehouse; onClose: () => void }) {
  const [assignedIds, setAssignedIds] = useState<number[]>([])
  const [accounts, setAccounts] = useState<StaffAccount[]>([])
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [removingId, setRemovingId] = useState<number | null>(null)
  const [error, setError] = useState<string>()

  const loadData = useCallback(async () => {
    setLoading(true)
    setError(undefined)
    try {
      const [staffIds, usersRes] = await Promise.all([
        warehouseApi.listStaff(warehouse.warehouse_id),
        adminApi.get('/admin/users', { params: { page: 1, limit: 100 } }),
      ])
      setAssignedIds(Array.isArray(staffIds) ? staffIds : [])
      setAccounts(Array.isArray(usersRes.data?.data) ? usersRes.data.data : [])
    } catch (err: any) {
      setError(err?.message || err?.response?.data?.error || 'Không thể tải danh sách nhân viên kho')
    } finally {
      setLoading(false)
    }
  }, [warehouse.warehouse_id])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const accountById = useMemo(() => {
    const map = new Map<number, StaffAccount>()
    for (const acc of accounts) map.set(acc.user_id, acc)
    return map
  }, [accounts])

  const assignedSet = useMemo(() => new Set(assignedIds), [assignedIds])

  const assignedRows = useMemo(() => assignedIds.map(id => {
    const acc = accountById.get(id)
    return {
      user_id: id,
      full_name: acc?.full_name || `Tài khoản #${id}`,
      email: acc?.email || '—',
      roles: acc?.roles ?? [],
    }
  }), [assignedIds, accountById])

  const selectableOptions = useMemo(() => accounts
    .filter(acc => acc.status !== 'inactive' && !assignedSet.has(acc.user_id))
    .filter(acc => (acc.roles ?? []).some(r => r.role_name === 'WarehouseStaff' || r.role_name === 'Admin'))
    .map(acc => {
      const roleText = (acc.roles ?? [])
        .map(r => (roleLabels as Record<string, string>)[r.role_name] ?? r.role_name)
        .join(', ')
      return {
        value: acc.user_id,
        label: `#${acc.user_id} · ${acc.full_name} (${acc.email})${roleText ? ` — ${roleText}` : ''}`,
      }
    }), [accounts, assignedSet])

  const handleAssign = async () => {
    if (selectedIds.length === 0) return
    setSubmitting(true)
    try {
      for (const user_id of selectedIds) {
        await warehouseApi.assignStaff(warehouse.warehouse_id, { user_id })
      }
      message.success(`Đã phân công ${selectedIds.length} nhân viên vào kho`)
      setSelectedIds([])
      await loadData()
    } catch (err: any) {
      message.error(err?.message || 'Không thể phân công nhân viên')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRemove = async (userId: number) => {
    setRemovingId(userId)
    try {
      await warehouseApi.removeStaff(warehouse.warehouse_id, userId)
      message.success('Đã gỡ nhân viên khỏi kho')
      await loadData()
    } catch (err: any) {
      message.error(err?.message || 'Không thể gỡ nhân viên khỏi kho')
    } finally {
      setRemovingId(null)
    }
  }

  return <Modal
    open
    width={720}
    title={'Nhân viên kho · ' + warehouse.warehouse_name}
    onCancel={onClose}
    footer={<Button onClick={onClose}>Đóng</Button>}
    destroyOnClose>
    <Space direction="vertical" size="middle" style={{ width: '100%' }}>
      {error && <Alert type="error" showIcon message={error}
        action={<Button size="small" onClick={() => void loadData()}>Thử lại</Button>} />}

      <Space.Compact style={{ width: '100%' }}>
        <Select
          mode="multiple"
          allowClear
          showSearch
          optionFilterProp="label"
          style={{ width: '100%' }}
          placeholder="Chọn một hoặc nhiều nhân viên kho / quản trị viên để phân công..."
          value={selectedIds}
          onChange={setSelectedIds}
          options={selectableOptions}
          loading={loading}
          notFoundContent={loading ? 'Đang tải...' : 'Không còn nhân viên kho phù hợp để thêm'}
        />
        <Button type="primary" icon={<PlusOutlined />} loading={submitting}
          disabled={selectedIds.length === 0} onClick={() => void handleAssign()}>
          Thêm
        </Button>
      </Space.Compact>

      <Table
        rowKey="user_id"
        size="small"
        loading={loading}
        pagination={false}
        locale={{ emptyText: 'Kho này chưa có nhân viên nào được phân công.' }}
        dataSource={assignedRows}
        columns={[
          { title: 'ID', dataIndex: 'user_id', width: 70 },
          { title: 'Họ và tên', dataIndex: 'full_name', width: 170 },
          { title: 'Email', dataIndex: 'email' },
          {
            title: 'Vai trò', dataIndex: 'roles', width: 170,
            render: (roles: StaffAccount['roles']) => (roles ?? []).map(role =>
              <Tag key={role.role_id} color={role.role_name === 'WarehouseStaff' ? 'cyan' : 'blue'}>
                {(roleLabels as Record<string, string>)[role.role_name] ?? role.role_name}
              </Tag>),
          },
          {
            title: 'Thao tác', width: 90,
            render: (_, row) => <Popconfirm
              title="Gỡ nhân viên khỏi kho này?"
              okText="Gỡ" cancelText="Hủy"
              onConfirm={() => void handleRemove(row.user_id)}>
              <Button danger size="small" icon={<DeleteOutlined />} loading={removingId === row.user_id}>Gỡ</Button>
            </Popconfirm>,
          },
        ]}
      />
    </Space>
  </Modal>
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

