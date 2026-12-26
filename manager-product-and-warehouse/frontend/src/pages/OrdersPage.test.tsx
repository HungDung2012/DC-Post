// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { fill, ok, openPage } from './pageTestSupport'
import { parcel, parcelPage } from './parcelTestSupport'

describe('Customer parcel orders', () => {
  it('shows canonical contacts, declared cargo and transport fee with the operational state', async () => {
    const { fetcher } = openPage('don-hang', 'STAFF', (url) => {
      if (url.pathname.endsWith('/customer-parcels')) return ok(parcelPage)
      if (url.pathname.endsWith('/customer-parcels/DC-0007')) return ok(parcel)
      throw new Error('Unexpected path ' + url.pathname)
    })
    fireEvent.click(await screen.findByRole('button', { name: 'DC-0007' }))
    const detail = within(await screen.findByRole('dialog', { name: /DC-0007/ }))
    expect(detail.getByText('Nguyễn An')).toBeVisible()
    expect(detail.getByText('12 Lê Lợi, Hà Nội')).toBeVisible()
    expect(detail.getByText('Trần Bình')).toBeVisible()
    expect(detail.getByText('45 Nguyễn Huệ, Đà Nẵng')).toBeVisible()
    expect(detail.getByText('Sách giáo khoa')).toBeVisible()
    expect(detail.getByText(/25[.\s]000/)).toBeVisible()
    expect(detail.getByText('Phí vận chuyển')).toBeVisible()
    expect(detail.getByText('Đang luân chuyển')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Tạo đơn hàng' })).toBeNull()
    expect(fetcher.mock.calls.every(([, init]) => (init?.method ?? 'GET') === 'GET')).toBe(true)
  })

  it('sends canonical search and pagination and displays parcels awaiting warehouse reception', async () => {
    const { fetcher } = openPage('don-hang', 'ADMIN', (url) => {
      if (!url.pathname.endsWith('/customer-parcels')) throw new Error('Unexpected path')
      return ok({ ...parcelPage, items: [{ ...parcel, operation: null }], pagination: {
        page: Number(url.searchParams.get('page')), limit: 20, total: 25,
      } })
    })
    expect(await screen.findByText('Chờ tiếp nhận')).toBeVisible()
    fill('Tìm đơn gửi', 'An & Bình')
    fireEvent.click(screen.getByRole('button', { name: 'Tìm kiếm' }))
    await waitFor(() => expect(fetcher).toHaveBeenCalledWith('/api/v1/customer-parcels?page=1&limit=20&q=An+%26+B%C3%ACnh', expect.anything()))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Trang sau' })).toBeEnabled())
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }))
    await waitFor(() => expect(fetcher).toHaveBeenCalledWith('/api/v1/customer-parcels?page=2&limit=20&q=An+%26+B%C3%ACnh', expect.anything()))
  })

  it('surfaces owner unavailability and reloads through the same owner API on retry', async () => {
    let unavailable = true
    openPage('don-hang', 'STAFF', () => unavailable
      ? Response.json({ success: false, error: { code: 'ERR_CUSTOMER_UNAVAILABLE', message: 'Không đọc được đơn gửi.' } }, { status: 503 })
      : ok(parcelPage))
    expect(await screen.findByRole('alert')).toHaveTextContent('ERR_CUSTOMER_UNAVAILABLE')
    expect(screen.queryByText('DC-0007')).toBeNull()
    unavailable = false
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByRole('button', { name: 'DC-0007' })).toBeVisible()
  })

  it('does not request all customer parcels for a Customer session', async () => {
    const { fetcher } = openPage('don-hang', 'CUSTOMER', () => { throw new Error('Must not load private parcels') })
    expect(await screen.findByText(/Bạn không có quyền truy cập/)).toBeVisible()
    expect(fetcher.mock.calls.some(([url]) => String(url).includes('/api/v1/'))).toBe(false)
  })
})
