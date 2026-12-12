import { useCallback } from 'react'
import { Button, Card, Col, Row, Space, Statistic, Typography } from 'antd'
import { BarcodeOutlined, DatabaseOutlined, InboxOutlined, ShopOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import warehouseApi from '../../api/warehouseClient'
import { QueryError, useWarehouseQuery, WarehouseHeading } from './warehouseUI'

export default function WarehouseDashboard({ basePath = '/warehouse' }: { basePath?: string }) {
  const load = useCallback(async (signal: AbortSignal) => {
    const from = new Date()
    from.setDate(from.getDate() - 6)
    const fromDate = new Intl.DateTimeFormat('sv-SE').format(from)
    const [warehouses, products, parcels, transactions] = await Promise.all([
      warehouseApi.listWarehouses({ limit: 1 }, signal),
      warehouseApi.listProducts({ limit: 1 }, signal),
      warehouseApi.listCustomerParcels({ limit: 1 }, signal),
      warehouseApi.listInventoryTransactions({ limit: 1, from_date: fromDate }, signal),
    ])
    return [warehouses.meta.total_items, products.meta.total_items, parcels.pagination.total, transactions.meta.total_items]
  }, [])
  const summary = useWarehouseQuery(load)
  const cards = [
    { title: 'Kho & Bưu cục', icon: <ShopOutlined />, path: '/warehouses', action: 'Xem kho' },
    { title: 'Sản phẩm', icon: <InboxOutlined />, path: '/products', action: 'Xem sản phẩm' },
    { title: 'Vận đơn khách hàng', icon: <BarcodeOutlined />, path: '/parcels', action: 'Xem vận đơn' },
    { title: 'Giao dịch trong 7 ngày', icon: <DatabaseOutlined />, path: '/inventory', action: 'Xem tồn kho' },
  ]

  return <section className="page-stack">
    <WarehouseHeading title="Tổng quan kho" />
    <QueryError error={summary.error} retry={summary.reload} />
    <Row gutter={[16, 16]}>
      {cards.map(({ title, icon, path, action }, index) => <Col key={path} xs={24} sm={12} xl={6}>
        <Card className="content-card" bordered={false}>
          <Space direction="vertical" size="middle">
            <Statistic title={<Typography.Text type="secondary">{title}</Typography.Text>}
              value={summary.data?.[index] ?? '—'} loading={summary.loading} prefix={icon} />
            <Link to={basePath + path}><Button>{action}</Button></Link>
          </Space>
        </Card>
      </Col>)}
    </Row>
  </section>
}

