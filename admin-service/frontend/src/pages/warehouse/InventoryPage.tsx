import { useCallback, useState } from 'react'
import {
  Button, Card, Checkbox, DatePicker, Empty, Form, Input, InputNumber, Select, Space, Table, Tabs, Tag,
} from 'antd'
import type { TableColumnsType } from 'antd'
import { MinusCircleOutlined, PlusOutlined } from '@ant-design/icons'
import warehouseApi from '../../api/warehouseClient'
import type { Inventory, InventoryTransaction, InventoryTxFilter, StockItem } from '../../types/warehouse'
import { stockRequest } from './warehouseOperations'
import type { StockMode } from './warehouseOperations'
import {
  dateTime, integerIdRule, loadAllProducts, loadAllWarehouses, MutationModal, QueryError, useWarehousePagination,
  useWarehouseQuery, WarehouseHeading, warehouseOptions,
} from './warehouseUI'

const txLabels: Record<string, string> = {
  IMPORT: 'Nhập kho', EXPORT: 'Xuất kho', ADJUST: 'Kiểm kê',
  RESERVE: 'Giữ tồn', RELEASE: 'Giải phóng tồn', RETURN: 'Hoàn hàng',
}
const stockActions: { mode: StockMode; label: string }[] = [
  { mode: 'import', label: 'Nhập kho' }, { mode: 'export', label: 'Xuất kho' }, { mode: 'adjust', label: 'Kiểm kê' },
]
const inventoryColumns: TableColumnsType<Inventory> = [
  { title: 'Mã sản phẩm', dataIndex: ['product', 'product_code'] },
  { title: 'Tên sản phẩm', dataIndex: ['product', 'product_name'] },
  { title: 'Tồn thực tế', dataIndex: 'quantity', align: 'right' },
  { title: 'Đang giữ', dataIndex: 'reserved_quantity', align: 'right' },
  { title: 'Khả dụng', dataIndex: 'available_quantity', align: 'right' },
]

type CountValues = { product_id: number; actual_quantity: number }
type TransferValues = { items: StockItem[] }

function StockDialog({ mode, warehouseId, onClose, onSaved }: {
  mode: StockMode; warehouseId: number; onClose: () => void; onSaved: () => void
}) {
  const products = useWarehouseQuery(loadAllProducts)
  const options = products.data?.map(product => ({
    value: product.product_id, label: product.product_code + ' · ' + product.product_name,
  }))
  const productSelect = <Select showSearch optionFilterProp="label" loading={products.loading}
    options={options} placeholder="Chọn sản phẩm" />
  const productError = <QueryError error={products.error} retry={products.reload} />

  if (mode === 'adjust') {
    return <MutationModal<CountValues> title="Kiểm kê tồn kho" success="Đã cập nhật tồn kho"
      onClose={onClose} onSave={async values => {
        await warehouseApi.adjustStock(stockRequest('adjust', warehouseId, values))
        onSaved()
      }}>
      {productError}
      <Form.Item name="product_id" label="Sản phẩm" rules={[integerIdRule]}>{productSelect}</Form.Item>
      <Form.Item name="actual_quantity" label="Số lượng kiểm kê" rules={[{ ...integerIdRule, min: 0 }]}>
        <InputNumber min={0} max={2147483647} precision={0} style={{ width: '100%' }} />
      </Form.Item>
    </MutationModal>
  }

  const importing = mode === 'import'
  return <MutationModal<TransferValues> title={importing ? 'Nhập kho' : 'Xuất kho'}
    success={importing ? 'Đã nhập kho' : 'Đã xuất kho'} onClose={onClose}
    onSave={async values => {
      const data = stockRequest(mode, warehouseId, values)
      if (new Set(data.items.map(item => item.product_id)).size !== data.items.length) {
        throw new Error('Mỗi sản phẩm chỉ được chọn một lần.')
      }
      await (importing ? warehouseApi.importStock(data) : warehouseApi.exportStock(data))
      onSaved()
    }}>
    {productError}
    <Form.List name="items" initialValue={[{ quantity: 1 }]} rules={[{
      validator: (_, items: StockItem[]) => items?.length
        ? Promise.resolve() : Promise.reject(new Error('Thêm ít nhất một sản phẩm.')),
    }]}>
      {(fields, { add, remove }, { errors }) => <>
        {fields.map(({ key, name }) => <div key={key} className="stock-item-row">
          <Form.Item name={[name, 'product_id']} label="Sản phẩm" rules={[integerIdRule]}>{productSelect}</Form.Item>
          <Form.Item name={[name, 'quantity']} label="Số lượng" rules={[integerIdRule]}>
            <InputNumber min={1} max={2147483647} precision={0} style={{ width: '100%' }} />
          </Form.Item>
          <Button type="text" danger icon={<MinusCircleOutlined />} aria-label="Bỏ sản phẩm"
            disabled={fields.length === 1} onClick={() => remove(name)} />
        </div>)}
        <Form.ErrorList errors={errors} />
        <Button type="dashed" block icon={<PlusOutlined />} onClick={() => add({ quantity: 1 })}>Thêm sản phẩm</Button>
      </>}
    </Form.List>
  </MutationModal>
}

function InventoryTransactions({ warehouseId }: { warehouseId?: number }) {
  const [filters, setFilters] = useState<InventoryTxFilter>({})
  const { query, pagination, reset } = useWarehousePagination()
  const products = useWarehouseQuery(loadAllProducts)
  const load = useCallback((signal: AbortSignal) =>
    warehouseApi.listInventoryTransactions({ ...query, ...filters, warehouse_id: warehouseId }, signal),
  [filters, query, warehouseId])
  const transactions = useWarehouseQuery(load)

  function setFilter(update: InventoryTxFilter) {
    setFilters(value => ({ ...value, ...update }))
    reset()
  }

  const columns: TableColumnsType<InventoryTransaction> = [
    { title: 'Thời gian', dataIndex: 'created_at', render: dateTime },
    { title: 'Kho', dataIndex: ['warehouse', 'warehouse_name'] },
    { title: 'Sản phẩm', render: (_, row) => row.product.product_code + ' · ' + row.product.product_name },
    { title: 'Loại giao dịch', dataIndex: 'transaction_type', render: (type: string) => <Tag>{txLabels[type] ?? type}</Tag> },
    { title: 'Số lượng', dataIndex: 'quantity', align: 'right' },
    { title: 'Vận đơn', dataIndex: 'shipment_id', render: (id: number | null) => id ?? '—' },
    { title: 'Người thực hiện', dataIndex: 'performed_by' },
  ]

  return <>
    <div className="table-toolbar">
      <Select aria-label="Loại giao dịch" placeholder="Loại giao dịch" allowClear style={{ width: 170 }}
        onChange={transaction_type => setFilter({ transaction_type })}
        options={Object.entries(txLabels).map(([value, label]) => ({ value, label }))} />
      <Select aria-label="Sản phẩm" placeholder="Sản phẩm" allowClear showSearch optionFilterProp="label"
        loading={products.loading} style={{ width: 200 }} onChange={product_id => setFilter({ product_id })}
        options={products.data?.map(product => ({ value: product.product_id, label: product.product_code + ' · ' + product.product_name }))} />
      <DatePicker.RangePicker format="DD/MM/YYYY" style={{ maxWidth: '100%' }}
        onChange={dates => setFilter({ from_date: dates?.[0]?.format('YYYY-MM-DD'), to_date: dates?.[1]?.format('YYYY-MM-DD') })} />
      <InputNumber aria-label="ID vận đơn" placeholder="ID vận đơn" min={1} max={2147483647} precision={0}
        style={{ width: 130 }} onChange={id => setFilter({ shipment_id: id ?? undefined })} />
      <InputNumber aria-label="ID người thực hiện" placeholder="ID người thực hiện" min={1} max={2147483647} precision={0}
        style={{ width: 160 }} onChange={id => setFilter({ performed_by: id ?? undefined })} />
    </div>
    <QueryError error={products.error} retry={products.reload} />
    <QueryError error={transactions.error} retry={transactions.reload} />
    <Table rowKey="transaction_id" columns={columns} dataSource={transactions.data?.items} loading={transactions.loading}
      pagination={pagination(transactions.data?.meta.total_items)} scroll={{ x: 910 }} />
  </>
}

export default function InventoryPage() {
  const warehouses = useWarehouseQuery(loadAllWarehouses)
  const [warehouseId, setWarehouseId] = useState<number>()
  const [search, setSearch] = useState('')
  const [lowStock, setLowStock] = useState(false)
  const [tab, setTab] = useState('inventory')
  const [mode, setMode] = useState<StockMode>()
  const { query, pagination, reset } = useWarehousePagination()
  const load = useCallback((signal: AbortSignal) => warehouseApi.listWarehouseInventory(warehouseId!, {
    ...query, search: search || undefined, low_stock: lowStock || undefined,
  }, signal), [warehouseId, query, search, lowStock])
  const inventory = useWarehouseQuery(warehouseId === undefined ? null : load)
  const canMutate = warehouseId !== undefined && !!inventory.data && !inventory.loading

  return <div className="page-stack">
    <WarehouseHeading title="Tồn kho & Giao dịch" />
    <Card className="table-card" bordered={false}>
      <div className="table-toolbar">
        <Select aria-label="Chọn kho" placeholder="Chọn kho" allowClear showSearch optionFilterProp="label"
          options={warehouseOptions(warehouses.data)} loading={warehouses.loading} style={{ width: 260, maxWidth: '100%' }}
          value={warehouseId} onChange={id => { setWarehouseId(id); reset() }} />
      </div>
      <QueryError error={warehouses.error} retry={warehouses.reload} />
      <Tabs activeKey={tab} onChange={setTab} items={[
        {
          key: 'inventory', label: 'Tồn kho', children: <>
            {warehouseId === undefined ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Chọn kho để xem tồn kho" /> : <>
              <div className="table-toolbar">
                <Input.Search aria-label="Tìm tồn kho" allowClear className="search-input" placeholder="Mã hoặc tên sản phẩm"
                  onSearch={value => { setSearch(value.trim()); reset() }} />
                <Checkbox checked={lowStock} onChange={event => { setLowStock(event.target.checked); reset() }}>Tồn thấp</Checkbox>
                <Space wrap>
                  {stockActions.map(action => <Button key={action.mode} type={action.mode === 'import' ? 'primary' : 'default'}
                    disabled={!canMutate} onClick={() => setMode(action.mode)}>{action.label}</Button>)}
                </Space>
              </div>
              <QueryError error={inventory.error} retry={inventory.reload} />
              <Table rowKey="inventory_id" columns={inventoryColumns} dataSource={inventory.data?.items} loading={inventory.loading}
                pagination={pagination(inventory.data?.meta.total_items)} scroll={{ x: 670 }} />
            </>}
          </>,
        },
        {
          key: 'transactions', label: 'Giao dịch tồn kho',
          children: tab === 'transactions' ? <InventoryTransactions key={warehouseId ?? 'all'} warehouseId={warehouseId} /> : null,
        },
      ]} />
    </Card>
    {mode && warehouseId !== undefined &&
      <StockDialog mode={mode} warehouseId={warehouseId} onClose={() => setMode(undefined)} onSaved={inventory.reload} />}
  </div>
}

