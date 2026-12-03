import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Button, Card, Form, Input, Modal, Select, Space, Table, Tag, Typography, message, Popconfirm, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { PlusOutlined, SearchOutlined, EditOutlined, LockOutlined, UnlockOutlined, ReloadOutlined } from '@ant-design/icons'
import api from '../api/client'

export type Field = {
  name:string; label:string; required?:boolean; type?:'text'|'password'|'textarea'|'select'|'multi'
  options?:{label:string;value:string}[]; placeholder?:string
}
export type Column = { title:string; dataIndex?:string; render?:(value:any, record:any)=>ReactNode; width?:number }
type Props = {
  title:string; subtitle:string; endpoint:string; keyField:string; fields:Field[]; columns:Column[]
  createLabel?:string; searchPlaceholder?:string
}

export default function ResourcePage({ title, subtitle, endpoint, keyField, fields, columns, createLabel='Thêm mới', searchPlaceholder='Tìm kiếm...' }:Props) {
  const [rows,setRows] = useState<any[]>([])
  const [loading,setLoading] = useState(false)
  const [search,setSearch] = useState('')
  const [status,setStatus] = useState<string>()
  const [role,setRole] = useState<string>()
  const [page,setPage] = useState(1)
  const [limit,setLimit] = useState(10)
  const [total,setTotal] = useState(0)
  const [saving,setSaving] = useState(false)
  const [open,setOpen] = useState(false)
  const [editing,setEditing] = useState<any>(null)
  const [form] = Form.useForm()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get(`/admin/${endpoint}`, { params:{ q:search, status:endpoint==='users'?status:undefined, role, page, limit } })
      setRows(res.data.data || []); setTotal(res.data.pagination?.total ?? (res.data.data||[]).length)
    } catch (error:any) {
      message.error(error.response?.data?.message || `Không tải được ${title.toLowerCase()}`)
    } finally { setLoading(false) }
  },[endpoint,search,title,status,role,page,limit])

  useEffect(()=>{ void load() },[load])

  const openCreate = () => { setEditing(null); form.resetFields(); form.setFieldsValue({status:'active'}); setOpen(true) }
  const openEdit = (record:any) => {
    setEditing(record)
    form.resetFields()
    const values:any = { ...record }
    if (record.roles) values.roles = record.roles.map((r:any)=>r.role_name)
    if (endpoint === 'shops') values.full_name = record.owner_name
    values.password = ''
    form.setFieldsValue(values)
    setOpen(true)
  }
  const save = async () => {
    try {
      const values = await form.validateFields()
      setSaving(true)
      if (editing && !values.password) delete values.password
      if (editing) await api.put(`/admin/${endpoint}/${editing[keyField]}`,values)
      else await api.post(`/admin/${endpoint}`,values)
      message.success(editing ? 'Cập nhật thành công' : 'Tạo mới thành công')
      setOpen(false); await load()
    } catch (error:any) {
      if (error?.errorFields) return
      message.error(error.response?.data?.message || 'Không thể lưu dữ liệu')
    } finally { setSaving(false) }
  }
  const toggleStatus = async (record:any) => {
    const next = record.status === 'active' ? 'inactive' : 'active'
    try {
      await api.patch(`/admin/${endpoint}/${record[keyField]}/status`,{status:next})
      message.success(next==='active'?'Đã kích hoạt':'Đã khóa/ngừng hoạt động')
      await load()
    } catch (error:any) { message.error(error.response?.data?.message || 'Không thể cập nhật trạng thái') }
  }

  const tableColumns:ColumnsType<any> = [
    ...columns.map((col:any)=>({
      title:col.title,
      dataIndex:col.dataIndex,
      width:col.width,
      render:col.render
    })),
    { title:'Trạng thái', dataIndex:'status', width:130, render:(status:string)=><Tag color={status==='active'?'success':'default'}>{status==='active'?'Đang hoạt động':'Đã khóa / ngừng'}</Tag> },
    { title:'Thao tác', key:'actions', width:150, fixed:'right', render:(_:any,record:any)=><Space>
      <Tooltip title="Chỉnh sửa"><Button icon={<EditOutlined/>} onClick={()=>openEdit(record)} /></Tooltip>
      <Popconfirm title={record.status==='active'?'Khóa tài khoản này?':'Kích hoạt lại?'} onConfirm={()=>toggleStatus(record)} okText="Xác nhận" cancelText="Hủy">
        <Tooltip title={record.status==='active'?'Khóa / ngừng':'Kích hoạt'}><Button danger={record.status==='active'} icon={record.status==='active'?<LockOutlined/>:<UnlockOutlined/>}/></Tooltip>
      </Popconfirm>
    </Space> }
  ]

  return <div className="page-stack">
    <div className="page-heading"><div><Typography.Title level={2}>{title}</Typography.Title><Typography.Text type="secondary">{subtitle}</Typography.Text></div>
      <Button type="primary" icon={<PlusOutlined/>} onClick={openCreate}>{createLabel}</Button>
    </div>
    <Card bordered={false} className="table-card">
      <div className="table-toolbar">
        <Input allowClear prefix={<SearchOutlined/>} placeholder={searchPlaceholder} value={search} onChange={e=>{setPage(1);setSearch(e.target.value)}} onPressEnter={load} className="search-input"/>
        <Select allowClear placeholder="Trạng thái" style={{width:170}} value={status} onChange={v=>{setPage(1);setStatus(v)}} options={[{value:'active',label:'Hoạt động'},{value:'inactive',label:'Đã khóa / ngừng'}]}/>
        {endpoint==='users'&&<Select allowClear placeholder="Vai trò" style={{width:190}} value={role} onChange={v=>{setPage(1);setRole(v)}} options={[{value:'Admin',label:'Quản trị viên'},{value:'Shop',label:'Shop'},{value:'Warehouse Staff',label:'Nhân viên kho'},{value:'Shipper',label:'Nhân viên vận chuyển'},{value:'Customer',label:'Khách hàng'}]}/>}
        <Button icon={<ReloadOutlined/>} onClick={load}>Làm mới</Button>
      </div>
      <Table rowKey={keyField} columns={tableColumns} dataSource={endpoint==='users'||!status?rows:rows.filter(r=>r.status===status)} loading={loading} scroll={{x:950}} pagination={endpoint==='users'?{current:page,pageSize:limit,total,showSizeChanger:true,onChange:(p,l)=>{setPage(p);setLimit(l)},showTotal:t=>`Tổng ${t} bản ghi`}:{pageSize:10,showSizeChanger:true,showTotal:t=>`Tổng ${t} bản ghi`}} />
    </Card>
    <Modal title={editing?'Cập nhật thông tin':'Thêm mới'} open={open} onCancel={()=>setOpen(false)} onOk={save} okText="Lưu dữ liệu" cancelText="Hủy" width={620} confirmLoading={saving} forceRender>
      <Form form={form} layout="vertical" className="resource-form">
        <div className="form-grid">
          {fields.map(field=><Form.Item key={field.name} name={field.name} label={field.label} rules={[...(field.required && !(editing && field.type==='password')?[{required:true,message:`Vui lòng nhập ${field.label.toLowerCase()}`}]:[]),...(field.name==='email'?[{type:'email' as const,message:'Email không hợp lệ'}]:[]),...(field.type==='password'?[{min:8,message:'Tối thiểu 8 ký tự'}]:[])]} className={field.type==='textarea'?'form-span':''}>
            {field.type==='select' || field.type==='multi'
              ? <Select mode={field.type==='multi'?'multiple':undefined} placeholder={field.placeholder || `Chọn ${field.label.toLowerCase()}`} options={field.options} />
              : field.type==='password'
                ? <Input.Password placeholder={editing?'Để trống nếu không đổi mật khẩu':'Nhập mật khẩu'} />
                : field.type==='textarea'
                  ? <Input.TextArea rows={3} placeholder={field.placeholder}/>
                  : <Input placeholder={field.placeholder || `Nhập ${field.label.toLowerCase()}`}/>}
          </Form.Item>)}
        </div>
      </Form>
    </Modal>
  </div>
}
