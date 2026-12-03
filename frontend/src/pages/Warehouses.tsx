import ResourcePage from './ResourcePage'
import type { Field, Column } from './ResourcePage'

const fields:Field[] = [
  {name:'warehouse_name',label:'Tên kho',required:true},
  {name:'address',label:'Địa chỉ kho',required:true},
  {name:'phone',label:'Số điện thoại'},
  {name:'area',label:'Khu vực phụ trách'},
  {name:'status',label:'Trạng thái',type:'select',options:[{label:'Đang hoạt động',value:'active'},{label:'Ngừng hoạt động',value:'inactive'}]}
]
const columns:Column[] = [
  {title:'Tên kho',dataIndex:'warehouse_name',width:220},
  {title:'Địa chỉ',dataIndex:'address',width:300},
  {title:'Điện thoại',dataIndex:'phone',width:150},
  {title:'Khu vực',dataIndex:'area',width:180}
]
export default function Warehouses(){return <ResourcePage title="Quản lý kho" subtitle="Quản lý thông tin kho, địa chỉ và khu vực phụ trách" endpoint="warehouses" keyField="warehouse_id" fields={fields} columns={columns} searchPlaceholder="Tìm theo tên kho, địa chỉ hoặc khu vực"/>}
