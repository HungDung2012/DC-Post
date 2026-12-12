import { Alert, Tag } from 'antd'
import type { CurrentUser } from '../auth/AuthContext'
import { roleLabels } from '../auth/roles'
import ResourcePage from './ResourcePage'
import type { Column, Field } from './ResourcePage'

const roleOptions = Object.entries(roleLabels).map(([value, label]) => ({ value, label }))

const fields: Field[] = [
  { name: 'full_name', label: 'Họ và tên', required: true },
  { name: 'email', label: 'Email', required: true, placeholder: 'ten@gmail.com' },
  { name: 'phone', label: 'Số điện thoại' },
  { name: 'password', label: 'Mật khẩu', type: 'password', required: true },
  { name: 'address', label: 'Địa chỉ' },
  { name: 'roles', label: 'Vai trò', type: 'multi', required: true, options: roleOptions },
  {
    name: 'status', label: 'Trạng thái', type: 'select',
    options: [{ label: 'Đang hoạt động', value: 'active' }, { label: 'Đã khóa', value: 'inactive' }],
  },
]

const columns: Column[] = [
  { title: 'ID', dataIndex: 'user_id', width: 70 },
  { title: 'Họ và tên', dataIndex: 'full_name', width: 190 },
  { title: 'Email', dataIndex: 'email', width: 220 },
  { title: 'Số điện thoại', dataIndex: 'phone', width: 140 },
  {
    title: 'Vai trò', dataIndex: 'roles', width: 190,
    render: (roles?: CurrentUser['roles']) => (roles ?? []).map(role =>
      <Tag key={role.role_id} color={role.role_name === 'WarehouseStaff' ? 'cyan' : 'blue'}>
        {(roleLabels as Record<string, string>)[role.role_name] ?? role.role_name}
      </Tag>,
    ),
  },
]

export default function Users() {
  return <div className="page-stack">
    <Alert type="info" showIcon
      message="Tài khoản Shipper nên được tạo tại mục Quản lý nhân viên vận chuyển để hệ thống tạo hồ sơ và cấp vai trò đồng bộ." />
    <ResourcePage title="Quản lý tài khoản" subtitle="Quản lý thông tin, trạng thái và vai trò của người dùng"
      endpoint="users" keyField="user_id" fields={fields} columns={columns}
      searchPlaceholder="Tìm theo tên, email hoặc số điện thoại" />
  </div>
}
