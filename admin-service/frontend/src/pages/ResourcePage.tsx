import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import {
  Button, Card, Form, Input, Modal, Select, Space, Table, Tag,
  Typography, message, Popconfirm, Tooltip
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
  PlusOutlined, SearchOutlined, EditOutlined, LockOutlined,
  UnlockOutlined, ReloadOutlined, DeleteOutlined
} from '@ant-design/icons'
import api from '../api/client'
import { PHONE_PATTERN } from './accountRules'

export type Field = {
  name: string
  label: string
  required?: boolean
  type?: 'text' | 'password' | 'textarea' | 'select' | 'multi'
  options?: { label: string; value: string }[]
  placeholder?: string
  visibleWhen?: (values: Record<string, any>) => boolean
}

export type Column = {
  title: string
  dataIndex?: string
  render?: (value: any, record: any) => ReactNode
  width?: number
}

type Props = {
  title: string
  subtitle: string
  endpoint: string
  keyField: string
  fields: Field[]
  columns: Column[]
  createLabel?: string
  searchPlaceholder?: string
  allowCreate?: boolean
  allowDelete?: boolean
  deleteTitle?: string
  deleteDescription?: string
  getDeleteState?: (record: any, meta: { activeAdminCount?: number }) => { disabled: boolean; reason?: string }
}

export default function ResourcePage({
  title,
  subtitle,
  endpoint,
  keyField,
  fields,
  columns,
  createLabel = 'Thêm mới',
  searchPlaceholder = 'Tìm kiếm...',
  allowCreate = true,
  allowDelete = false,
  deleteTitle = 'Xóa tài khoản?',
  deleteDescription,
  getDeleteState,
}: Props) {
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<string>()
  const [role, setRole] = useState<string>()
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [total, setTotal] = useState(0)
  const [activeAdminCount, setActiveAdminCount] = useState<number>()
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | number | null>(null)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<any>(null)
  const [form] = Form.useForm()
  const formValues = Form.useWatch([], form)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get(`/admin/${endpoint}`, {
        params: {
          q: search,
          status: endpoint === 'users' ? status : undefined,
          role: endpoint === 'users' ? role : undefined,
          page,
          limit
        }
      })
      const data = res.data.data || []
      setRows(data)
      setTotal(res.data.pagination?.total ?? data.length)
      setActiveAdminCount(res.data.active_admin_count)
    } catch (error: any) {
      message.error(error.response?.data?.message || `Không tải được ${title.toLowerCase()}`)
    } finally {
      setLoading(false)
    }
  }, [endpoint, search, title, status, role, page, limit])

  useEffect(() => { void load() }, [load])

  const openCreate = () => {
    setEditing(null)
    form.resetFields()
    form.setFieldsValue({ status: 'active' })
    setOpen(true)
  }

  const openEdit = (record: any) => {
    setEditing(record)
    form.resetFields()
    const values: any = { ...record }
    if (record.roles) values.roles = record.roles.map((item: any) => item.role_name)
    if (endpoint === 'users') {
      values.area = record.area ?? ''
      values.vehicle_plate = record.vehicle_plate ?? ''
      values.identity_number = record.identity_number ?? ''
      values.notes = record.notes ?? ''
    }
    values.password = ''
    form.setFieldsValue(values)
    setOpen(true)
  }

  const save = async () => {
    try {
      const values = await form.validateFields()
      setSaving(true)
      if (editing && !values.password) delete values.password

      if (editing) {
        await api.put(`/admin/${endpoint}/${editing[keyField]}`, values)
      } else {
        await api.post(`/admin/${endpoint}`, values)
      }

      message.success(editing ? 'Cập nhật thành công' : 'Tạo mới thành công')
      setOpen(false)
      await load()
    } catch (error: any) {
      if (error?.errorFields) return
      message.error(error.response?.data?.message || 'Không thể lưu dữ liệu')
    } finally {
      setSaving(false)
    }
  }

  const toggleStatus = async (record: any) => {
    const next = record.status === 'active' ? 'inactive' : 'active'
    try {
      await api.patch(`/admin/${endpoint}/${record[keyField]}/status`, { status: next })
      message.success(next === 'active' ? 'Đã kích hoạt tài khoản' : 'Đã khóa tài khoản')
      await load()
    } catch (error: any) {
      message.error(error.response?.data?.message || 'Không thể cập nhật trạng thái')
    }
  }

  const deleteRecord = async (record: any) => {
    const id = record[keyField]
    setDeletingId(id)
    try {
      const response = await api.delete(`/admin/${endpoint}/${id}`)
      message.success(response.data?.message || 'Đã xóa tài khoản')
      await load()
    } catch (error: any) {
      message.error(error.response?.data?.message || 'Không thể xóa tài khoản')
    } finally {
      setDeletingId(null)
    }
  }

  const actionWidth = allowDelete ? 205 : 150
  const tableColumns: ColumnsType<any> = [
    ...columns.map((col) => ({
      title: col.title,
      dataIndex: col.dataIndex,
      width: col.width,
      render: col.render
    })),
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      width: 140,
      render: (value: string) => (
        <Tag color={value === 'active' ? 'success' : 'default'}>
          {value === 'active' ? 'Đang hoạt động' : 'Đã khóa / ngừng'}
        </Tag>
      )
    },
    {
      title: 'Thao tác',
      key: 'actions',
      width: actionWidth,
      fixed: 'right',
      render: (_: any, record: any) => {
        const deleteState = allowDelete ? getDeleteState?.(record, { activeAdminCount }) : undefined
        const deleteLabel = `Xóa ${record.full_name || 'nhân viên'}`
        return (
          <Space size={6}>
            <Tooltip title="Chỉnh sửa thông tin">
              <Button icon={<EditOutlined />} onClick={() => openEdit(record)} />
            </Tooltip>
            <Popconfirm
              title={record.status === 'active' ? 'Khóa tài khoản này?' : 'Kích hoạt lại tài khoản?'}
              onConfirm={() => toggleStatus(record)}
              okText="Xác nhận"
              cancelText="Hủy"
            >
              <Tooltip title={record.status === 'active' ? 'Khóa tài khoản' : 'Kích hoạt'}>
                <Button
                  danger={record.status === 'active'}
                  icon={record.status === 'active' ? <LockOutlined /> : <UnlockOutlined />}
                />
              </Tooltip>
            </Popconfirm>
            {allowDelete && (deleteState?.disabled ? (
              <Tooltip title={deleteState.reason}>
                <span tabIndex={0} aria-label={deleteLabel}>
                  <Button danger disabled icon={<DeleteOutlined />} aria-label={deleteLabel} />
                </span>
              </Tooltip>
            ) : (
              <Popconfirm
                title={deleteTitle}
                description={deleteDescription}
                okText="Xóa nhân viên"
                cancelText="Không xóa"
                okButtonProps={{ danger: true, loading: deletingId === record[keyField] }}
                onConfirm={() => deleteRecord(record)}
              >
                <Tooltip title="Xóa nhân viên">
                  <Button
                    danger
                    icon={<DeleteOutlined />}
                    loading={deletingId === record[keyField]}
                    aria-label={deleteLabel}
                  />
                </Tooltip>
              </Popconfirm>
            ))}
          </Space>
        )
      }
    }
  ]

  const visibleRows = endpoint === 'users' || !status
    ? rows
    : rows.filter((record) => record.status === status)

  return (
    <div className="page-stack">
      <div className="page-heading">
        <div>
          <Typography.Title level={2}>{title}</Typography.Title>
          <Typography.Text type="secondary">{subtitle}</Typography.Text>
        </div>
        {allowCreate && (
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            {createLabel}
          </Button>
        )}
      </div>

      <Card bordered={false} className="table-card">
        <div className="table-toolbar">
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder={searchPlaceholder}
            value={search}
            onChange={(event) => { setPage(1); setSearch(event.target.value) }}
            onPressEnter={load}
            className="search-input"
          />
          <Select
            allowClear
            placeholder="Trạng thái"
            style={{ width: 170 }}
            value={status}
            onChange={(value) => { setPage(1); setStatus(value) }}
            options={[
              { value: 'active', label: 'Đang hoạt động' },
              { value: 'inactive', label: 'Đã khóa / ngừng' }
            ]}
          />
          {endpoint === 'users' && (
            <Select
              allowClear
              placeholder="Vai trò"
              style={{ width: 190 }}
              value={role}
              onChange={(value) => { setPage(1); setRole(value) }}
              options={fields.find(field => field.name === 'roles')?.options}
            />
          )}
          <Button icon={<ReloadOutlined />} onClick={() => void load()} loading={loading}>
            Làm mới
          </Button>
        </div>

        <Table
          rowKey={keyField}
          columns={tableColumns}
          dataSource={visibleRows}
          loading={loading}
          scroll={{ x: allowDelete ? 1120 : 950 }}
          pagination={endpoint === 'users' ? {
            current: page,
            pageSize: limit,
            total,
            showSizeChanger: true,
            onChange: (nextPage, nextLimit) => { setPage(nextPage); setLimit(nextLimit) },
            showTotal: (count) => `Tổng ${count} bản ghi`
          } : {
            pageSize: 10,
            showSizeChanger: true,
            showTotal: (count) => `Tổng ${count} bản ghi`
          }}
        />
      </Card>

      <Modal
        title={editing ? 'Cập nhật thông tin' : 'Thêm mới'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={save}
        okText="Lưu dữ liệu"
        cancelText="Hủy"
        width={620}
        confirmLoading={saving}
        forceRender
      >
        <Form form={form} layout="vertical" className="resource-form">
          <div className="form-grid">
            {fields.filter(field => !field.visibleWhen || field.visibleWhen(formValues ?? {})).map((field) => (
              <Form.Item
                key={field.name}
                name={field.name}
                label={field.label}
                rules={[
                  ...(field.required && !(editing && field.type === 'password')
                    ? [{ required: true, message: `Vui lòng nhập ${field.label.toLowerCase()}` }]
                    : []),
                  ...(field.name === 'email'
                    ? [
                        { type: 'email' as const, message: 'Email không hợp lệ' },
                        { pattern: /^[^\s@]+@gmail\.com$/i, message: 'Chỉ chấp nhận địa chỉ @gmail.com' }
                      ]
                    : []),
                  ...(field.name === 'phone'
                    ? [{ pattern: PHONE_PATTERN, transform: (value?: string) => value?.trim(), message: 'Số điện thoại chỉ gồm 9 đến 15 chữ số' }]
                    : []),
                  ...(field.type === 'password'
                    ? [{ min: 8, message: 'Tối thiểu 8 ký tự' }]
                    : [])
                ]}
                className={field.type === 'textarea' ? 'form-span' : ''}
              >
                {field.type === 'select' || field.type === 'multi' ? (
                  <Select
                    mode={field.type === 'multi' ? 'multiple' : undefined}
                    placeholder={field.placeholder || `Chọn ${field.label.toLowerCase()}`}
                    options={field.options}
                  />
                ) : field.type === 'password' ? (
                  <Input.Password placeholder={editing ? 'Để trống nếu không đổi mật khẩu' : 'Nhập mật khẩu'} />
                ) : field.type === 'textarea' ? (
                  <Input.TextArea rows={3} placeholder={field.placeholder} />
                ) : (
                  <Input placeholder={field.placeholder || `Nhập ${field.label.toLowerCase()}`} />
                )}
              </Form.Item>
            ))}
          </div>
        </Form>
      </Modal>
    </div>
  )
}
