import { useEffect, useState } from 'react'
import { Card, Col, Row, Spin, Statistic, Typography, Tag, Space, Button, Alert, Table } from 'antd'
import {
  UserOutlined, ShopOutlined, CarOutlined, HomeOutlined, ContainerOutlined,
  CheckCircleOutlined, SyncOutlined, WarningOutlined, RiseOutlined
} from '@ant-design/icons'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import {statusColor} from './orderShared'
import api from '../api/client'

type Summary = { users:number; shops:number; shippers:number; warehouses:number; orders:number; delivered:number; delivering:number; failed:number;pending:number;cancelled:number }
const number = (value?: number) => (value || 0).toLocaleString('vi-VN')

export default function Dashboard() {
  const {user}=useAuth()
  const [recent,setRecent]=useState<any[]>([])
  const [data, setData] = useState<Summary | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const refresh=()=>{api.get('/admin/dashboard/summary').then((res) => {setData(res.data.data);setError('')}).catch((e) => setError(e.response?.data?.message || 'Không tải được dữ liệu tổng quan'));api.get('/admin/orders',{params:{limit:5}}).then(r=>setRecent(r.data.data||[])).catch(()=>{})};refresh();const timer=setInterval(refresh,30000);return()=>clearInterval(timer)
  }, [])

  const cards = data ? [
    { title:'Tổng vận đơn', value:data.orders, icon:<ContainerOutlined />, color:'#2563eb', bg:'#eff6ff' },
    { title:'Tài khoản', value:data.users, icon:<UserOutlined />, color:'#7c3aed', bg:'#f5f3ff' },
    { title:'Shop đang quản lý', value:data.shops, icon:<ShopOutlined />, color:'#0891b2', bg:'#ecfeff' },
    { title:'Nhân viên vận chuyển', value:data.shippers, icon:<CarOutlined />, color:'#ea580c', bg:'#fff7ed' },
    { title:'Kho hoạt động', value:data.warehouses, icon:<HomeOutlined />, color:'#16a34a', bg:'#f0fdf4' }
  ] : []

  const chartData = data ? [
    { name:'Đã giao', value:data.delivered },
    { name:'Đang giao', value:data.delivering },
    { name:'Thất bại', value:data.failed },
    { name:'Chờ xử lý', value:data.pending },{name:'Đã hủy',value:data.cancelled}
  ] : []

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div><Typography.Title level={2}>Tổng quan hệ thống</Typography.Title><Typography.Text type="secondary">Theo dõi vận đơn, nhân sự và hiệu quả giao nhận</Typography.Text></div>
        <Tag color="success" icon={<RiseOutlined />}>Tự cập nhật · 30 giây</Tag>
      </div>
      <div className="welcome-banner"><div><div className="eyebrow">KHÔNG GIAN LÀM VIỆC</div><h2>Xin chào, {user?.full_name}</h2><p>Quản lý luồng giao nhận, theo dõi đơn cần xử lý và phân công nhân sự.</p></div><Space wrap><Link to="/orders"><Button type="primary" size="large">Quản lý vận đơn</Button></Link><Link to="/statistics"><Button size="large">Xem báo cáo</Button></Link></Space></div>
      {error && <Alert type="error" message={error}/>}
      {!data ? (error?null:<div className="loading-panel"><Spin size="large" /></div>) : <>
        <Row gutter={[16,16]}>
          {cards.map((card) => <Col xs={24} sm={12} xl={8} key={card.title}>
            <Card className="stat-card" bordered={false}>
              <div className="stat-top"><span>{card.title}</span><span className="stat-icon" style={{ color:card.color, background:card.bg }}>{card.icon}</span></div>
              <Statistic value={card.value} formatter={(v) => number(Number(v))} />
              <Typography.Text type="secondary" className="stat-caption">Số liệu hiện tại</Typography.Text>
            </Card>
          </Col>)}
        </Row>
        <Row gutter={[16,16]}>
          <Col xs={24} xl={15}>
            <Card bordered={false} className="content-card" title="Tình hình vận đơn" extra={<Tag color="blue">Tổng: {number(data.orders)}</Tag>}>
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top:10, right:12, left:-18, bottom:0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} />
                    <YAxis allowDecimals={false} axisLine={false} tickLine={false} />
                    <Tooltip />
                    <Bar dataKey="value" fill="#e11d36" radius={[7,7,0,0]} maxBarSize={54} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </Col>
          <Col xs={24} xl={9}>
            <Card bordered={false} className="content-card" title="Tóm tắt trạng thái">
              <div className="status-summary">
                <div><span className="status-dot green" /><span>Giao thành công</span><strong>{number(data.delivered)}</strong><CheckCircleOutlined className="status-symbol green-text" /></div>
                <div><span className="status-dot blue" /><span>Đang giao</span><strong>{number(data.delivering)}</strong><SyncOutlined className="status-symbol blue-text" /></div>
                <div><span className="status-dot red" /><span>Giao thất bại</span><strong>{number(data.failed)}</strong><WarningOutlined className="status-symbol red-text" /></div>
              </div>
              <div className="summary-note">Số liệu tự cập nhật mỗi 30 giây.</div>
            </Card>
          </Col>
        </Row>
        <Card className="content-card" title="Vận đơn mới tiếp nhận" extra={<Link to="/orders">Xem tất cả</Link>}><Table rowKey="order_id" dataSource={recent} pagination={false} scroll={{x:600}} columns={[{title:'Mã vận đơn',dataIndex:'order_code'},{title:'Người gửi',render:(_:any,r:any)=>r.sender_name||r.customer?.full_name},{title:'Người nhận',dataIndex:'receiver_name'},{title:'Trạng thái',render:(_:any,r:any)=><Tag color={statusColor[r.status?.status_code]}>{r.status?.status_name}</Tag>},{title:'Ngày tạo',render:(_:any,r:any)=>new Date(r.created_at).toLocaleString('vi-VN')}]}/></Card>
      </>}
    </div>
  )
}
