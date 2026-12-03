import ResourcePage from './ResourcePage'
import type { Field, Column } from './ResourcePage'
import { Tag } from 'antd'

const roleLabels: Record<string, string> = {
  Admin: 'Quản trị viên',
  Shop: 'Shop',
  'Warehouse Staff': 'Nhân viên kho',
  Shipper: 'Nhân viên vận chuyển',
  Customer: 'Khách hàng'
}

const fields:Field[] = [
  {name:'full_name',label:'Họ và tên',required:true},
  {name:'email',label:'Email',required:true},
  {name:'phone',label:'Số điện thoại'},
  {name:'password',label:'Mật khẩu',type:'password',required:true},
  {name:'address',label:'Địa chỉ'},
  {name:'roles',label:'Vai trò',type:'multi',required:true,options:[
    {label:'Quản trị viên',value:'Admin'},{label:'Shop',value:'Shop'},{label:'Nhân viên kho',value:'Warehouse Staff'},{label:'Nhân viên vận chuyển',value:'Shipper'},{label:'Khách hàng',value:'Customer'}
  ]},
  {name:'status',label:'Trạng thái',type:'select',options:[{label:'Đang hoạt động',value:'active'},{label:'Đã khóa',value:'inactive'}]}
]
const columns:Column[] = [
  {title:'Họ và tên',dataIndex:'full_name',width:190},
  {title:'Email',dataIndex:'email',width:220},
  {title:'Số điện thoại',dataIndex:'phone',width:140},
  {title:'Vai trò',dataIndex:'roles',width:190,render:(roles:any[])=><>{(roles||[]).map(r=><Tag key={r.role_id} color="blue">{roleLabels[r.role_name]||r.role_name}</Tag>)}</>}
]
export default function Users(){return <ResourcePage title="Quản lý tài khoản" subtitle="Quản lý thông tin, trạng thái và vai trò của người dùng" endpoint="users" keyField="user_id" fields={fields} columns={columns} searchPlaceholder="Tìm theo tên, email hoặc số điện thoại"/>}
