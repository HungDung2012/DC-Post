import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Button, Card, Col, Row, Tag, Typography, message } from 'antd'
import { SafetyCertificateOutlined, UserOutlined, TruckOutlined, ArrowRightOutlined, CheckCircleFilled } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import api from '../api/client'

const roleInfo: Record<string, { label: string; description: string; color: string; icon: ReactNode; code: string; permissions: string[] }> = {
  Admin: {
    label: 'Quản trị viên',
    description: 'Quản lý tài khoản, hồ sơ nhân viên vận chuyển và quyền truy cập trong phạm vi hệ thống.',
    color: 'purple', icon: <UserOutlined />, code: 'ADMIN',
    permissions: ['Xem bảng điều khiển và số liệu tổng hợp', 'Tạo, chỉnh sửa, khóa hoặc mở khóa tài khoản', 'Quản lý hồ sơ nhân viên vận chuyển', 'Theo dõi vị trí GPS trên bản đồ']
  },
  Shipper: {
    label: 'Nhân viên vận chuyển',
    description: 'Xem hồ sơ cá nhân, các đơn được phân công và cập nhật kết quả lấy/giao hàng theo quy trình.',
    color: 'blue', icon: <TruckOutlined />, code: 'SHIPPER',
    permissions: ['Xem và cập nhật hồ sơ cá nhân', 'Chỉ xem các đơn được phân công', 'Cập nhật trạng thái lấy hàng và giao hàng', 'Chia sẻ vị trí GPS khi thực hiện giao hàng']
  }
}

export default function Roles() {
  const [roles, setRoles] = useState<any[]>([])
  useEffect(() => {
    api.get('/admin/roles').then(response => setRoles(response.data.data || [])).catch(error => message.error(error.response?.data?.message || 'Không tải được vai trò'))
  }, [])

  return <div className="page-stack roles-page">
    <div className="page-heading">
      <div><span className="section-kicker">BẢO MẬT & PHÂN QUYỀN</span><Typography.Title level={2}>Vai trò người dùng</Typography.Title><Typography.Text type="secondary">Quyền truy cập được xác định theo vai trò của từng tài khoản.</Typography.Text></div>
    </div>
    <div className="roles-intro"><div className="roles-intro-icon"><SafetyCertificateOutlined /></div><div><strong>Kiểm soát truy cập theo vai trò</strong><span>Mỗi tài khoản chỉ sử dụng được các chức năng phù hợp với nhiệm vụ được cấp.</span></div><Tag color="success">Đang áp dụng</Tag></div>
    <Row gutter={[20, 20]}>
      {roles.filter(role => roleInfo[role.role_name]).map(role => {
        const info = roleInfo[role.role_name]
        return <Col xs={24} xl={12} key={role.role_id}>
          <Card bordered={false} className={`role-card role-card-${role.role_name.toLowerCase()}`}>
            <div className="role-card-top"><div className="role-icon">{info.icon}</div><Tag color={info.color}>{info.label}</Tag><span className="role-code">{info.code}</span></div>
            <Typography.Title level={4}>{info.label}</Typography.Title>
            <Typography.Paragraph>{info.description}</Typography.Paragraph>
            <div className="role-permission-title">QUYỀN CHỨC NĂNG</div>
            <ul className="role-permission-list">{info.permissions.map(permission => <li key={permission}><CheckCircleFilled />{permission}</li>)}</ul>
            <div className="role-card-bottom"><span><SafetyCertificateOutlined /> Mã vai trò: <strong>{role.role_name}</strong></span></div>
          </Card>
        </Col>
      })}
    </Row>
    <Card bordered={false} className="role-guidance-card">
      <div className="role-guidance-icon"><UserOutlined /></div>
      <div className="role-guidance-copy"><strong>Cấp quyền cho nhân viên mới</strong><span>Tạo nhân viên tại mục Quản lý nhân viên vận chuyển. Hệ thống tự tạo hồ sơ và gán vai trò Shipper để đồng bộ dữ liệu.</span></div>
      <Link to="/shippers"><Button type="primary">Mở quản lý nhân viên <ArrowRightOutlined /></Button></Link>
    </Card>
  </div>
}
