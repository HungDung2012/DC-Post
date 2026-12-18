import { useCallback } from 'react'
import { Button, Card, Col, Row, Space, Statistic, Typography } from 'antd'
import { BarcodeOutlined, DatabaseOutlined, ShopOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import warehouseApi from '../../api/warehouseClient'
import { QueryError, useWarehouseQuery, WarehouseHeading } from './warehouseUI'

export default function WarehouseDashboard({ basePath = '/warehouse' }: { basePath?: string }) {
  const load = useCallback(async (signal: AbortSignal) => {
    const [warehouses, parcels] = await Promise.all([
      warehouseApi.listWarehouses({ limit: 1 }, signal),
      warehouseApi.listCustomerParcels({ limit: 1 }, signal),
    ])
    return [warehouses.meta.total_items, parcels.pagination.total]
  }, [])
  const summary = useWarehouseQuery(load)
  const cards = [
    { title: 'Kho & Bưu cục', icon: <ShopOutlined />, path: '/warehouses', action: 'Xem kho' },
    { title: 'Vận đơn khách hàng', icon: <BarcodeOutlined />, path: '/parcels', action: 'Xem vận đơn' },
  ]

  return <section className="page-stack">
    <WarehouseHeading title="Tổng quan kho" />
    <QueryError error={summary.error} retry={summary.reload} />
    <Row gutter={[16, 16]}>
      {cards.map(({ title, icon, path, action }, index) => <Col key={path} xs={24} sm={12} xl={8}>
        <Card className="content-card" bordered={false}>
          <Space direction="vertical" size="middle">
            <Statistic title={<Typography.Text type="secondary">{title}</Typography.Text>}
              value={summary.data?.[index] ?? '—'} loading={summary.loading} prefix={icon} />
            <Link to={basePath + path}><Button>{action}</Button></Link>
          </Space>
        </Card>
      </Col>)}
      <Col xs={24} sm={12} xl={8}>
        <Card className="content-card" bordered={false}>
          <Space direction="vertical" size="middle">
            <Typography.Text type="secondary"><DatabaseOutlined /> Tồn kho tại kho</Typography.Text>
            <Link to={basePath + '/inventory'}><Button>Xem tồn kho</Button></Link>
          </Space>
        </Card>
      </Col>
    </Row>
  </section>
}

