import ResourcePage from './ResourcePage'
import type { Field, Column } from './ResourcePage'

const fields: Field[] = [
  { name: 'full_name', label: 'Họ và tên nhân viên', required: true },
  { name: 'email', label: 'Email đăng nhập', required: true, placeholder: 'ten@gmail.com' },
  { name: 'phone', label: 'Số điện thoại' },
  { name: 'password', label: 'Mật khẩu', type: 'password', required: true },
  { name: 'address', label: 'Địa chỉ' },
  { name: 'area', label: 'Khu vực phụ trách' },
  { name: 'vehicle_plate', label: 'Phương tiện / biển số' },
  { name: 'identity_number', label: 'Số CCCD/CMND' },
  { name: 'notes', label: 'Ghi chú', type: 'textarea' },
  { name: 'status', label: 'Trạng thái', type: 'select', options: [{ label: 'Đang hoạt động', value: 'active' }, { label: 'Đã khóa', value: 'inactive' }] }
]

const columns: Column[] = [
  { title: 'Họ và tên', dataIndex: 'full_name', width: 180 },
  { title: 'Email', dataIndex: 'email', width: 220 },
  { title: 'Điện thoại', dataIndex: 'phone', width: 140 },
  { title: 'Khu vực', dataIndex: 'area', width: 180 },
  { title: 'Phương tiện', dataIndex: 'vehicle_plate', width: 140 },
  { title: 'CCCD/CMND', dataIndex: 'identity_number', width: 150 }
]

export default function Shippers() {
  return <ResourcePage
    title="Quản lý nhân viên vận chuyển"
    subtitle="Xem, tìm kiếm và chỉnh sửa hồ sơ vận hành, khóa hoặc mở tài khoản nhân viên vận chuyển"
    endpoint="shippers"
    keyField="shipper_id"
    fields={fields}
    columns={columns}
    searchPlaceholder="Tìm theo tên, email, điện thoại hoặc khu vực"
    allowCreate={false}
    allowDelete={false}
  />
}
