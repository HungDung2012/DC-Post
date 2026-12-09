// @vitest-environment jsdom
import { screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { list, ok, openPage, product, warehouse } from './pageTestSupport'
import { parcelPage } from './parcelTestSupport'

it('uses canonical parcel counts and keeps warehouse low-stock statistics', async () => {
  const { fetcher } = openPage('tong-quan', 'ADMIN', (url) => {
    if (url.pathname.endsWith('/customer-parcels')) return ok({ ...parcelPage, pagination: { page: 1, limit: 5, total: 120 } })
    if (url.pathname.endsWith('/products')) return list([product], url, 32)
    if (url.pathname.endsWith('/warehouses')) return list([warehouse], url)
    if (url.pathname.endsWith('/inventory')) return list([], url, 11)
    throw new Error('Unexpected path ' + url.pathname)
  })
  expect(await screen.findByText('DC-0007')).toBeVisible()
  expect(within(screen.getByText('Tổng đơn gửi').closest('article')!).getByText('120')).toBeVisible()
  expect(await screen.findByText('11 mặt hàng tồn thấp')).toBeVisible()
  expect(screen.getByText('Phí vận chuyển')).toBeVisible()
  expect(fetcher.mock.calls.some(([url]) => String(url).includes('/orders'))).toBe(false)
})

it('keeps the Customer session away from the staff parcel and inventory overview', async () => {
  const { fetcher } = openPage('tong-quan', 'CUSTOMER', (url) => list([product], url))
  expect(await screen.findByText('Hộp carton')).toBeVisible()
  expect(screen.queryByText('Tổng đơn gửi')).toBeNull()
  expect(fetcher.mock.calls.every(([url]) => !/customer-parcels|orders|warehouses|inventory/.test(String(url)))).toBe(true)
})
