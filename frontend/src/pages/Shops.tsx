import ResourcePage from './ResourcePage'
import type { Field, Column } from './ResourcePage'

const fields:Field[] = [
  {name:'shop_name',label:'Tên Shop',required:true},
  {name:'full_name',label:'Tên chủ Shop',required:true},
  {name:'email',label:'Email đăng nhập',required:true},
  {name:'phone',label:'Số điện thoại'},
  {name:'password',label:'Mật khẩu',type:'password',required:true},
  {name:'address',label:'Địa chỉ Shop'},
  {name:'notes',label:'Ghi chú',type:'textarea'},
  {name:'status',label:'Trạng thái',type:'select',options:[{label:'Đang hoạt động',value:'active'},{label:'Đã khóa',value:'inactive'}]}
]
const columns:Column[] = [
  {title:'Tên Shop',dataIndex:'shop_name',width:190},
  {title:'Chủ Shop',dataIndex:'owner_name',width:170},
  {title:'Email',dataIndex:'email',width:220},
  {title:'Số điện thoại',dataIndex:'phone',width:140},
  {title:'Địa chỉ',dataIndex:'address',width:240}
]
export default function Shops(){return <ResourcePage title="Quản lý Shop" subtitle="Quản lý hồ sơ Shop và tài khoản đăng nhập của chủ Shop" endpoint="shops" keyField="shop_id" fields={fields} columns={columns} searchPlaceholder="Tìm theo tên Shop, chủ Shop, email hoặc điện thoại"/>}
