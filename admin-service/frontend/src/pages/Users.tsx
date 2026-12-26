import { Tag } from 'antd'
import { useAuth } from '../auth/AuthContext'
import type { CurrentUser } from '../auth/AuthContext'
import { roleLabels } from '../auth/roles'
import ResourcePage from './ResourcePage'
import type { Column, Field } from './ResourcePage'
import { getUserDeleteState, shouldShowShipperFields } from './accountRules'

const roleOptions = Object.entries(roleLabels).map(([value, label]) => ({ value, label }))
const visibleForShipper: NonNullable<Field['visibleWhen']> = (values) => shouldShowShipperFields(values?.roles)

const fields: Field[] = [
  { name: 'full_name', label: 'Họ và tên', required: true },
  { name: 'email', label: 'Email', required: true, placeholder: 'ten@gmail.com' },
  { name: 'phone', label: 'Số điện thoại' },
  { name: 'password', label: 'Mật khẩu', type: 'password', required: true },
  { name: 'address', label: 'Địa chỉ' },
  { name: 'roles', label: 'Vai trò', type: 'multi', required: true, options: roleOptions },
  { name: 'area', label: 'Khu vực phụ trách', visibleWhen: visibleForShipper },
  { name: 'vehicle_plate', label: 'Phương tiện / biển số', visibleWhen: visibleForShipper },
  { name: 'identity_number', label: 'Số CCCD/CMND', visibleWhen: visibleForShipper },
  { name: 'notes', label: 'Ghi chú', type: 'textarea', visibleWhen: visibleForShipper },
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
  const { user } = useAuth()
  return <ResourcePage title="Quản lý tài khoản" subtitle="Quản lý thông tin, trạng thái và vai trò của người dùng"
    endpoint="users" keyField="user_id" fields={fields} columns={columns}
    searchPlaceholder="Tìm theo tên, email hoặc số điện thoại"
    allowDelete
    deleteTitle="Xóa tài khoản nhân viên?"
    deleteDescription="Tài khoản sẽ bị xóa nếu chưa có lịch sử nghiệp vụ. Nếu đang có vận đơn chưa hoàn tất hoặc còn phân công kho, hệ thống sẽ từ chối xóa."
    getDeleteState={(record, { activeAdminCount }) => getUserDeleteState(record, user?.user_id, activeAdminCount)}
  />
}
