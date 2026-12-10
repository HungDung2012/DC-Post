import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Alert, App, Button, Form, Modal, Typography } from 'antd'
import type { TablePaginationConfig } from 'antd'
import warehouseApi from '../../api/warehouseClient'
import type { PageQuery, PaginationMeta, Warehouse } from '../../types/warehouse'

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Không thể thực hiện yêu cầu.'
}

export function useWarehouseQuery<T>(load: ((signal: AbortSignal) => Promise<T>) | null) {
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<{ data?: T; error?: string; loading: boolean }>({ loading: Boolean(load) })
  useEffect(() => {
    if (!load) {
      setState({ loading: false })
      return
    }
    const controller = new AbortController()
    setState({ loading: true })
    load(controller.signal).then(data => {
      if (!controller.signal.aborted) setState({ data, loading: false })
    }, error => {
      if (!controller.signal.aborted) setState({ error: errorMessage(error), loading: false })
    })
    return () => controller.abort()
  }, [load, revision])

  return { ...state, reload: () => setRevision(value => value + 1) }
}

export function useWarehousePagination() {
  const [query, setQuery] = useState<Required<PageQuery>>({ page: 1, limit: 10 })
  function pagination(total: number | undefined): TablePaginationConfig {
    return {
      current: query.page, pageSize: query.limit, total, showSizeChanger: true,
      pageSizeOptions: [10, 20, 50, 100],
      showTotal: count => 'Tổng ' + count + ' bản ghi',
      onChange: (page, limit) => setQuery({ page: limit === query.limit ? page : 1, limit }),
    }
  }
  return { query, pagination, reset: () => setQuery(value => ({ ...value, page: 1 })) }
}

export function QueryError({ error, retry }: { error?: string; retry: () => void }) {
  return error ? <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }}
    action={<Button size="small" onClick={retry}>Thử lại</Button>} /> : null
}

export function WarehouseHeading({ title, actions }: { title: string; actions?: ReactNode }) {
  return <div className="page-heading">
    <Typography.Title level={2}>{title}</Typography.Title>
    {actions}
  </div>
}

export function MutationModal<Values extends object>({
  title, initialValues, children, onClose, onSave, success, okText = 'Lưu',
}: {
  title: string
  initialValues?: Partial<Values>
  children: ReactNode
  onClose: () => void
  onSave: (values: Values) => Promise<unknown>
  success: string
  okText?: string
}) {
  const [form] = Form.useForm<Values>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const { message } = App.useApp()

  async function submit(values: Values) {
    if (saving) return
    setSaving(true)
    setError(undefined)
    try {
      await onSave(values)
      void message.success(success)
      onClose()
    } catch (cause) {
      setError(errorMessage(cause))
    } finally {
      setSaving(false)
    }
  }

  return <Modal open title={title} okText={okText} cancelText="Hủy"
    confirmLoading={saving} closable={!saving} maskClosable={false}
    cancelButtonProps={{ disabled: saving }} onCancel={() => { if (!saving) onClose() }} onOk={() => form.submit()}>
    {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
    <Form<Values> form={form} layout="vertical" disabled={saving} initialValues={initialValues} onFinish={submit}>
      {children}
    </Form>
  </Modal>
}

async function allPages<T>(
  load: (query: PageQuery, signal: AbortSignal) => Promise<{ items: T[]; meta: PaginationMeta }>,
  signal: AbortSignal,
) {
  const items: T[] = []
  for (let page = 1; ; page += 1) {
    const result = await load({ page, limit: 100 }, signal)
    items.push(...result.items)
    if (page >= result.meta.total_pages || result.items.length === 0) return items
  }
}

export const loadAllWarehouses = (signal: AbortSignal) => allPages(warehouseApi.listWarehouses, signal)
export const loadAllProducts = (signal: AbortSignal) => allPages(warehouseApi.listProducts, signal)
export const warehouseOptions = (warehouses: Warehouse[] = []) => warehouses.map(warehouse => ({
  value: warehouse.warehouse_id, label: warehouse.warehouse_name + ' · #' + warehouse.warehouse_id,
}))

export const integerIdRule = { required: true, type: 'integer' as const, min: 1, max: 2147483647 }
export const dateTime = (value: string) => new Date(value).toLocaleString('vi-VN')

