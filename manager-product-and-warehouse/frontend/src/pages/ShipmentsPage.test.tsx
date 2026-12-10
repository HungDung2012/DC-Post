// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { DevRole } from '../context/AuthContext'
import type { ShipmentTrackingEvent } from '../types/api'
import { fill, list, ok, openPage, warehouse } from './pageTestSupport'

const trackingCode = 'TRK-0701'
const date = '2026-11-24T05:30:00Z'
const initial: ShipmentTrackingEvent = { event_id: 1, status_code: 'CREATED', status_name: 'Đã xuất kho',
  from_warehouse_id: null, warehouse_id: 1, scanned_by: 22, scanned_at: date }
const transit: ShipmentTrackingEvent = { event_id: 2, status_code: 'IN_TRANSIT', status_name: 'Đến kho trung chuyển',
  from_warehouse_id: 1, warehouse_id: 2, scanned_by: 22, scanned_at: date }

function setup(role: DevRole, receivingWarehouseOnly = false) {
  let events = [initial]
  const destination = { warehouse_id: 2, warehouse_name: 'Kho Đà Nẵng', address: 'Đà Nẵng' }
  return openPage('van-don', role, (url, method) => {
    const path = url.pathname.replace('/api/v1', '')
    if (path === '/warehouses') return list([warehouse, destination], url)
    if (path === '/shipments/701/tracking-events' && method === 'POST') {
      events = [transit, ...events]
      return ok(transit)
    }
    if (path === '/shipments/tracking/' + trackingCode && receivingWarehouseOnly && events.length === 1) {
      return Response.json({ success: false, error: {
        code: 'ERR_WAREHOUSE_ACCESS_DENIED', message: 'Vận đơn chưa đến kho được phân công.',
      } }, { status: 403 })
    }
    if (path === '/public/shipments/tracking/' + trackingCode) return ok({
      tracking_code: trackingCode, current_status: 'CREATED', current_status_name: 'Đã tạo',
      current_warehouse: { warehouse_name: warehouse.warehouse_name, address: warehouse.address },
      updated_at: initial.scanned_at, delivered_at: null,
      events: [{ status_code: initial.status_code, status_name: initial.status_name, occurred_at: initial.scanned_at, area: 'Hà Nội' }],
    })
    if (path === '/shipments/tracking/' + trackingCode && role !== 'CUSTOMER') return ok({
      shipment_id: 701, tracking_code: trackingCode, current_status: events[0].status_code,
      current_warehouse: events.length > 1 ? destination : warehouse, delivered_at: null, events,
    })
    return Response.json({ success: false, error: {
      code: 'ERR_RESOURCE_NOT_FOUND', message: 'Không tìm thấy vận đơn.',
    } }, { status: 404 })
  })
}

function click(name: string) {
  fireEvent.click(screen.getByRole('button', { name }))
}

function lookup(code = trackingCode) {
  fill('Mã vận đơn', code)
  click('Tra cứu')
}

describe('ShipmentsPage', () => {
  it('shows the failure reason from an authenticated tracking event', async () => {
    openPage('van-don?code=TRK-0701', 'STAFF', () => ok({ shipment_id: 701, tracking_code: trackingCode,
      current_status: 'DELIVERY_FAILED', current_warehouse: warehouse, delivered_at: null, events: [{
      ...transit, status_code: 'DELIVERY_FAILED', status_name: 'Giao hàng thất bại', note: 'Không liên lạc được người nhận',
    }] }))
    expect(await screen.findByText('Không liên lạc được người nhận')).toBeVisible()
  })

  it('loads the tracking code in a parcel detail link', async () => {
    const { fetcher } = openPage('van-don?code=DC%20%237', 'STAFF', () => ok({
      shipment_id: 701, tracking_code: 'DC #7', current_status: 'CREATED',
      current_warehouse: null, delivered_at: null, events: [],
    }))
    expect(await screen.findByRole('heading', { name: 'DC #7' })).toBeVisible()
    expect(fetcher).toHaveBeenCalledWith('/api/v1/shipments/tracking/DC%20%237', expect.anything())
  })

  it('retires SKU dispatch while retaining staff tracking', () => {
    const { fetcher } = setup('STAFF')
    expect(screen.queryByRole('button', { name: /T.o v.n ..n v. xu.t kho/ })).toBeNull()
    expect(fetcher.mock.calls.some(([url]) => /orders|customer-parcels/.test(String(url)))).toBe(false)
  })

  it('lets customers look up a shipment with a timeline and hides staff actions', async () => {
    const { fetcher } = setup('CUSTOMER')
    lookup('  ' + trackingCode + '  ')
    expect(await screen.findByRole('heading', { name: trackingCode })).toBeVisible()
    expect(screen.getByRole('list', { name: 'Lịch sử giao hàng' })).toHaveTextContent('Đã xuất kho')
    expect(screen.queryByRole('button', { name: 'Tạo vận đơn và xuất kho' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Quét mã cập nhật hành trình' })).toBeNull()
    expect(fetcher.mock.calls.some(([url]) => String(url).includes('/warehouses'))).toBe(false)
    expect(fetcher.mock.calls.some(([url]) => String(url).includes('/public/shipments/tracking/'))).toBe(true)
    expect(screen.queryByText('ID xử lý vận đơn')).toBeNull()
  })

  it('allows receiving staff to scan a shipment they cannot yet look up', async () => {
    const { fetcher } = setup('STAFF', true)
    lookup()
    fireEvent.click(await screen.findByRole('button', { name: 'Quét mã cập nhật hành trình' }))
    await within(screen.getByLabelText('Kho đến')).findByRole('option', { name: /Kho Đà Nẵng/ })
    fill('ID vận đơn', '701')
    fill('Kho đến', '2')
    click('Xác nhận')
    expect(await screen.findByRole('list', { name: 'Lịch sử giao hàng' })).toHaveTextContent('Đến kho trung chuyển')
    expect(fetcher).toHaveBeenCalledWith('/api/v1/shipments/701/tracking-events', expect.objectContaining({
      method: 'POST', body: expect.stringContaining('"warehouse_id":2'),
    }))
  })

  it('posts the scan warehouses and immediately reloads the timeline', async () => {
    const { fetcher } = setup('ADMIN')
    lookup()
    await screen.findByRole('heading', { name: trackingCode })
    click('Quét mã cập nhật hành trình')
    await within(screen.getByLabelText('Kho đến')).findByRole('option', { name: /Kho Đà Nẵng/ })
    fill('Trạng thái hành trình', 'IN_TRANSIT')
    fill('Kho đi', '1')
    fill('Kho đến', '2')
    click('Xác nhận')
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Lịch sử giao hàng' })).getByText('Đến kho trung chuyển')).toBeVisible())
    expect(fetcher).toHaveBeenCalledWith('/api/v1/shipments/701/tracking-events', expect.objectContaining({
      method: 'POST', body: expect.stringContaining('"status_code":"IN_TRANSIT"'),
    }))
    expect(fetcher.mock.calls.filter(([url]) => url === '/api/v1/shipments/tracking/' + trackingCode)).toHaveLength(2)
  })

  it('shows the API error code and message in a toast for a failed lookup', async () => {
    setup('CUSTOMER')
    lookup('UNKNOWN')
    const toast = await screen.findByRole('button', { name: 'Đóng thông báo' })
    expect(within(toast.parentElement!).getByRole('alert')).toHaveTextContent('ERR_RESOURCE_NOT_FOUND')
    expect(within(toast.parentElement!).getByRole('alert')).toHaveTextContent('Không tìm thấy vận đơn.')
  })
})
