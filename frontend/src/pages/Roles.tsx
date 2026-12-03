import { useEffect, useState } from 'react'
import { Card, Col, Row, Tag, Typography, message, Button } from 'antd'
import { SafetyCertificateOutlined } from '@ant-design/icons'
import api from '../api/client'
import { Link } from 'react-router-dom'

const descriptions:Record<string,string> = {
  Admin:'Quản trị toàn bộ hệ thống, tài khoản, dữ liệu vận hành và phân quyền.',
  Shop:'Tài khoản Shop dùng để tạo và theo dõi các vận đơn của Shop.',
  'Warehouse Staff':'Nhân viên kho xử lý nhập kho, xuất kho và trạng thái hàng hóa.',
  Shipper:'Nhận vận đơn được phân công, xác nhận lấy hàng và cập nhật kết quả giao hàng.',
  Customer:'Khách hàng tạo đơn hoặc tra cứu thông tin vận đơn theo quyền được cấp.'
}
const roleLabels:Record<string,string> = {
  Admin:'Quản trị viên',
  Shop:'Shop',
  'Warehouse Staff':'Nhân viên kho',
  Shipper:'Nhân viên vận chuyển',
  Customer:'Khách hàng'
}
export default function Roles(){
  const [roles,setRoles]=useState<any[]>([])
  useEffect(()=>{api.get('/admin/roles').then(r=>setRoles(r.data.data||[])).catch(e=>message.error(e.response?.data?.message||'Không tải được vai trò'))},[])
  return <div className="page-stack">
    <div className="page-heading"><div><Typography.Title level={2}>Phân quyền người dùng</Typography.Title><Typography.Text type="secondary">Các vai trò được sử dụng để kiểm soát quyền truy cập hệ thống (RBAC)</Typography.Text></div></div>
    <Row gutter={[16,16]}>
      {roles.map(role=><Col xs={24} md={12} xl={8} key={role.role_id}>
        <Card bordered={false} className="role-card">
          <div className="role-icon"><SafetyCertificateOutlined/></div>
          <Tag color={role.role_name==='Admin'?'purple':'blue'}>{roleLabels[role.role_name]||role.role_name}</Tag>
          <Typography.Paragraph style={{marginTop:14,marginBottom:0}}>{descriptions[role.role_name]||'Vai trò được khai báo trong hệ thống.'}</Typography.Paragraph>
        </Card>
      </Col>)}
    </Row>
    <Card bordered={false} className="content-card">
      <Typography.Title level={5}>Cấp và thu hồi vai trò</Typography.Title><Link to="/users"><Button type="primary">Quản lý phân quyền tài khoản</Button></Link>
      <Typography.Paragraph type="secondary">Mở menu “Tài khoản”, chọn thêm mới hoặc chỉnh sửa tài khoản, sau đó chọn một hoặc nhiều vai trò. Backend kiểm tra vai trò Admin ở mỗi API quản trị; việc ẩn/hiện menu ở giao diện không thay thế kiểm tra quyền phía máy chủ.</Typography.Paragraph>
    </Card>
  </div>
}
