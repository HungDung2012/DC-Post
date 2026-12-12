import { useCallback, useState } from 'react'
import { Button, Card, Form, Input, InputNumber, Table } from 'antd'
import type { TableColumnsType } from 'antd'
import { EditOutlined, PlusOutlined } from '@ant-design/icons'
import warehouseApi from '../../api/warehouseClient'
import type { CreateProductReq, Product } from '../../types/warehouse'
import { MutationModal, QueryError, useWarehousePagination, useWarehouseQuery, WarehouseHeading } from './warehouseUI'

const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })

export default function ProductsPage() {
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<Product | null>()
  const { query, pagination, reset } = useWarehousePagination()
  const load = useCallback((signal: AbortSignal) =>
    warehouseApi.listProducts({ ...query, search: search || undefined }, signal), [query, search])
  const products = useWarehouseQuery(load)

  const columns: TableColumnsType<Product> = [
    { title: 'Mã sản phẩm', dataIndex: 'product_code', width: 180 },
    { title: 'Tên sản phẩm', dataIndex: 'product_name' },
    { title: 'Đơn giá', dataIndex: 'unit_price', align: 'right', width: 150, render: (value: number) => currency.format(value) },
    { title: 'Thao tác', width: 110, render: (_, product) =>
      <Button icon={<EditOutlined />} onClick={() => setEditing(product)}>Sửa</Button> },
  ]

  return <div className="page-stack">
    <WarehouseHeading title="Sản phẩm" actions={
      <Button type="primary" icon={<PlusOutlined />} onClick={() => setEditing(null)}>Thêm sản phẩm</Button>} />
    <Card className="table-card" bordered={false}>
      <div className="table-toolbar">
        <Input.Search aria-label="Tìm sản phẩm" placeholder="Mã hoặc tên sản phẩm" className="search-input"
          allowClear onSearch={value => { setSearch(value.trim()); reset() }} />
      </div>
      <QueryError error={products.error} retry={products.reload} />
      <Table rowKey="product_id" columns={columns} dataSource={products.data?.items} loading={products.loading}
        scroll={{ x: 600 }} pagination={pagination(products.data?.meta.total_items)} />
    </Card>

    {editing !== undefined && <MutationModal<CreateProductReq>
      title={editing ? 'Cập nhật sản phẩm' : 'Thêm sản phẩm'} initialValues={editing ?? undefined}
      onClose={() => setEditing(undefined)} success="Đã lưu thông tin sản phẩm"
      onSave={async values => {
        const body = { product_name: values.product_name.trim(), unit_price: values.unit_price }
        if (editing) await warehouseApi.updateProduct(editing.product_id, body)
        else {
          await warehouseApi.createProduct({ ...body, product_code: values.product_code.trim() })
          reset()
        }
        products.reload()
      }}>
      <Form.Item name="product_code" label="Mã sản phẩm" rules={[{ required: true, whitespace: true, max: 255 }]}>
        <Input disabled={Boolean(editing)} maxLength={255} />
      </Form.Item>
      <Form.Item name="product_name" label="Tên sản phẩm" rules={[{ required: true, whitespace: true, max: 255 }]}>
        <Input maxLength={255} />
      </Form.Item>
      <Form.Item name="unit_price" label="Đơn giá (₫)" rules={[
        { required: true, type: 'number' },
        { validator: (_, value: number | undefined) => value == null || value > 0
          ? Promise.resolve() : Promise.reject(new Error('Đơn giá phải lớn hơn 0')) },
      ]}>
        <InputNumber min={0} style={{ width: '100%' }} />
      </Form.Item>
    </MutationModal>}
  </div>
}

