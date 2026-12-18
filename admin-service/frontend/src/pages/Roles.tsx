import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Button, Card, Col, Row, Tag, Typography, message } from 'antd'
import { SafetyCertificateOutlined, UserOutlined, TruckOutlined, ShopOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import api from '../api/client'

const roleInfo: Record<string, { label: string; description: string; color: string; icon: ReactNode }> = {
  Admin: { label: 'Quản trị viên', description: 'Quản lý tài khoản, hồ sơ nhân viên vận chuyển và quyền truy cập trong phạm vi hệ thống.', color: 'purple', icon: <UserOutlined /> },
  WarehouseStaff: { label: 'Nhân viên kho', description: 'Theo dõi hàng tại kho, tiếp nhận vận đơn và cập nhật hành trình trong phạm vi được cấp quyền.', color: 'cyan', icon: <ShopOutlined /> },
  Shipper: { label: 'Nhân viên vận chuyển', description: 'Xem hồ sơ cá nhân, xem các đơn được phân công và cập nhật kết quả lấy/giao hàng theo quy trình.', color: 'blue', icon: <TruckOutlined /> },
}

export default function Roles() {
  const [roles, setRoles] = useState<{ role_id: number; role_name: string }[]>([])
  useEffect(() => {
    api.get('/admin/roles').then(response => setRoles(response.data.data || [])).catch(error => message.error(error.response?.data?.message || 'Không tải được vai trò'))
  }, [])

  return <div className="page-stack">
    <div className="page-heading"><div><Typography.Title level={2}>Phân quyền</Typography.Title><Typography.Text type="secondary">Các vai trò và quyền truy cập được sử dụng trong hệ thống.</Typography.Text></div></div>
    <Row gutter={[16, 16]}>
      {roles.filter(role => roleInfo[role.role_name]).map(role => {
        const info = roleInfo[role.role_name]
        return <Col xs={24} md={8} key={role.role_id}>
          <Card bordered={false} className="role-card">
            <div className="role-icon"><SafetyCertificateOutlined /></div>
            <Tag color={info.color}>{info.label}</Tag>
            <Typography.Paragraph style={{ marginTop: 14, marginBottom: 0 }}>{info.description}</Typography.Paragraph>
            <div className="role-card-role">{info.icon} <span>Mã vai trò: {role.role_name}</span></div>
          </Card>
        </Col>
      })}
    </Row>
    <Card bordered={false} className="content-card">
      <Typography.Title level={5}>Cách cấp quyền nhân viên kho</Typography.Title>
      <Typography.Paragraph type="secondary">Gán vai trò Nhân viên kho trong mục Quản lý tài khoản. Sau đó phân công nhân viên vào kho phụ trách tại mục Kho &amp; Bưu cục.</Typography.Paragraph>
      <Link to="/users"><Button type="primary">Quản lý tài khoản</Button></Link>
    </Card>
    <Card bordered={false} className="content-card">
      <Typography.Title level={5}>Cách cấp quyền Shipper</Typography.Title>
      <Typography.Paragraph type="secondary">Tạo nhân viên tại mục Quản lý nhân viên vận chuyển. Hệ thống tạo hồ sơ và tự động gán vai trò Shipper cho tài khoản. Tài khoản chỉ đăng nhập được khi đang hoạt động và có hồ sơ hợp lệ.</Typography.Paragraph>
      <Link to="/shippers"><Button type="primary">Quản lý nhân viên vận chuyển</Button></Link>
    </Card>
  </div>
}
