import axios from 'axios'
import type { AxiosAdapter, AxiosRequestConfig } from 'axios'
import { expireSession, TOKEN_KEY } from '../auth/session.ts'
import type * as DTO from '../types/warehouse'

export class WarehouseApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: unknown

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'WarehouseApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

const browserSession = {
  getToken: () => localStorage.getItem(TOKEN_KEY),
  expire: expireSession,
}

export function createWarehouseClient(
  baseURL: string,
  session = browserSession,
  adapter?: AxiosAdapter,
) {
  const client = axios.create({ baseURL, timeout: 15000, adapter, headers: { Accept: 'application/json' } })
  client.interceptors.request.use(config => {
    const token = session.getToken()
    if (token) config.headers.set('Authorization', 'Bearer ' + token)
    return config
  })
  client.interceptors.response.use(undefined, error => {
    if (axios.isCancel(error)) throw error
    const status = error.response?.status ?? 0
    if (status === 401) session.expire()
    const body = (error.response?.data as DTO.ApiError | undefined)?.error
    throw new WarehouseApiError(
      status, body?.code ?? 'ERR_WAREHOUSE_API',
      body?.message ?? (status === 0 ? 'Không thể kết nối đến API kho.' : 'Yêu cầu đến API kho thất bại.'),
      body?.details,
    )
  })

  const invalidResponse = (status: number) =>
    new WarehouseApiError(status, 'ERR_INVALID_RESPONSE', 'Phản hồi API kho không hợp lệ.')

  async function request<T>(config: AxiosRequestConfig): Promise<DTO.ApiSuccess<T>> {
    const { data, status } = await client.request<DTO.ApiSuccess<T> | DTO.ApiError>(config)
    if (data?.success === false && data.error) {
      throw new WarehouseApiError(status, data.error.code, data.error.message, data.error.details)
    }
    if (data?.success !== true || typeof data.message !== 'string' || !('data' in data)) {
      throw invalidResponse(status)
    }
    return data
  }

  async function list<T>(url: string, params: object, signal?: AbortSignal) {
    const { data, meta } = await request<T[]>({ url, params, signal })
    if (!Array.isArray(data) || !meta ||
        ![meta.page, meta.limit, meta.total_items, meta.total_pages].every(Number.isInteger)) {
      throw invalidResponse(200)
    }
    return { items: data, meta }
  }

  async function get<T>(url: string, params?: object, signal?: AbortSignal) {
    return (await request<T>({ url, params, signal })).data
  }

  async function write<T>(method: 'POST' | 'PUT' | 'DELETE', url: string, data?: object) {
    return (await request<T>({ method, url, data })).data
  }

  return {
    listWarehouses: (query: DTO.WarehouseListQuery = {}, signal?: AbortSignal) =>
      list<DTO.Warehouse>('/warehouses', query, signal),
    createWarehouse: (data: DTO.WarehouseReq) => write<DTO.Warehouse>('POST', '/warehouses', data),
    updateWarehouse: (id: number, data: DTO.WarehouseReq) => write<DTO.Warehouse>('PUT', '/warehouses/' + id, data),
    assignStaff: (id: number, data: DTO.AssignStaffReq) => write<null>('POST', '/warehouses/' + id + '/staff', data),
    removeStaff: (id: number, userId: number) => write<null>('DELETE', '/warehouses/' + id + '/staff/' + userId),

    listProducts: (query: DTO.ProductListQuery = {}, signal?: AbortSignal) =>
      list<DTO.Product>('/products', query, signal),
    createProduct: (data: DTO.CreateProductReq) => write<DTO.Product>('POST', '/products', data),
    updateProduct: (id: number, data: DTO.UpdateProductReq) => write<DTO.Product>('PUT', '/products/' + id, data),

    listWarehouseInventory: (id: number, query: DTO.InventoryListQuery = {}, signal?: AbortSignal) =>
      list<DTO.Inventory>('/warehouses/' + id + '/inventory', query, signal),
    importStock: (data: DTO.ImportStockReq) => write<DTO.StockChangeResponse>('POST', '/inventory/import', data),
    exportStock: (data: DTO.ExportStockReq) => write<DTO.StockChangeResponse>('POST', '/inventory/export', data),
    adjustStock: (data: DTO.AdjustStockReq) => write<DTO.StockChangeResponse>('POST', '/inventory/adjust', data),
    listInventoryTransactions: (query: DTO.InventoryTxFilter = {}, signal?: AbortSignal) =>
      list<DTO.InventoryTransaction>('/inventory/transactions', query, signal),

    listCustomerParcels: (query: DTO.CustomerParcelQuery = {}, signal?: AbortSignal) =>
      get<DTO.CustomerParcelPage>('/customer-parcels', query, signal),
    getCustomerParcel: (code: string, signal?: AbortSignal) =>
      get<DTO.CustomerParcel>('/customer-parcels/' + encodeURIComponent(code), undefined, signal),
    getShipmentByTrackingCode: (code: string, signal?: AbortSignal) =>
      get<DTO.ShipmentTrackingResponse>('/shipments/tracking/' + encodeURIComponent(code), undefined, signal),
    scanTrackingEvent: (id: number, data: DTO.ScanTrackingEventReq) =>
      write<DTO.ShipmentTrackingEvent>('POST', '/shipments/' + id + '/tracking-events', data),
  }
}

const apiHost = globalThis.location?.hostname || '127.0.0.1'
const apiProtocol = globalThis.location?.protocol === 'https:' ? 'https:' : 'http:'
const warehouseApi = createWarehouseClient(import.meta.env?.VITE_WAREHOUSE_API_URL || (
  apiProtocol + '//' + apiHost + ':8082/api/v1'
))

export default warehouseApi

