import ResourcePage from './ResourcePage'
import type { Field, Column } from './ResourcePage'

const fields:Field[] = [
  {name:'full_name',label:'Họ và tên Shipper',required:true},
  {name:'email',label:'Email đăng nhập',required:true},
  {name:'phone',label:'Số điện thoại'},
  {name:'password',label:'Mật khẩu',type:'password',required:true},
  {name:'address',label:'Địa chỉ'},
  {name:'area',label:'Khu vực phụ trách'},
  {name:'vehicle_plate',label:'Biển số xe'},
  {name:'notes',label:'Ghi chú',type:'textarea'},
  {name:'status',label:'Trạng thái',type:'select',options:[{label:'Đang hoạt động',value:'active'},{label:'Đã khóa',value:'inactive'}]}
]
const columns:Column[] = [
  {title:'Họ tên',dataIndex:'full_name',width:180},
  {title:'Email',dataIndex:'email',width:220},
  {title:'Điện thoại',dataIndex:'phone',width:140},
  {title:'Khu vực',dataIndex:'area',width:180},
  {title:'Biển số xe',dataIndex:'vehicle_plate',width:130}
]
export default function Shippers(){return <ResourcePage title="Quản lý Shipper" subtitle="Quản lý hồ sơ, khu vực hoạt động và trạng thái Shipper" endpoint="shippers" keyField="shipper_id" fields={fields} columns={columns} searchPlaceholder="Tìm theo tên, email, điện thoại hoặc khu vực"/>}
