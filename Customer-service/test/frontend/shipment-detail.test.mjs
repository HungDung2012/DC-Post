import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { detail, shipment } from './fixtures/shipment-receipt.mjs';

const client = new URL('../../client/', import.meta.url);
const require = createRequire(new URL('package.json', client));
let vite;
let renderDetail;
let renderList;

before(async () => {
  const { createServer } = await import(pathToFileURL(require.resolve('vite')).href);
  vite = await createServer({
    root: fileURLToPath(client),
    server: { middlewareMode: true, watch: null, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
    appType: 'custom',
    plugins: [{
      name: 'shipment-detail-test',
      enforce: 'pre',
      resolveId(id) {
        if (id === '/shipment-detail-test.js') return id;
        if (id.replaceAll('\\', '/').endsWith('/features/auth/AuthProvider')) return '/shipment-detail-auth.js';
      },
      load(id) {
        if (id === '/shipment-detail-auth.js') {
          return `export const useAuth = () => ({ account: {
            id: 1, fullName: 'Test customer', email: 'customer@example.test', phone: '0901234567', roles: ['CUSTOMER'],
          } });`;
        }
        if (id !== '/shipment-detail-test.js') return;
        return `
          import { createElement as h } from 'react';
          import { renderToStaticMarkup } from 'react-dom/server';
          import { MemoryRouter, Route, Routes } from 'react-router-dom';
          import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
          import { ShipmentDetailPage } from '/src/features/shipments/pages/ShipmentDetailPage.tsx';
          import { ShipmentsPage } from '/src/features/shipments/pages/ShipmentsPage.tsx';

          export function renderDetail(detail) {
            const id = detail.shipment.shipmentId;
            const queries = new QueryClient();
            queries.setQueryData(['shipment', 1, id], detail);
            return renderToStaticMarkup(
              h(QueryClientProvider, { client: queries },
                h(MemoryRouter, { initialEntries: ['/dashboard/shipments/' + id] },
                  h(Routes, null,
                    h(Route, { path: '/dashboard/shipments/:id', element: h(ShipmentDetailPage) })))));
          }

          export function renderList(summary) {
            const queries = new QueryClient();
            queries.setQueryData(['shipments', 1, { page: 0, size: 20 }], {
              items: [summary], page: 0, size: 20, totalElements: 1, totalPages: 1,
              capabilities: { paymentMethodFilter: true, paymentStatusFilter: false, shippingStatusFilter: false },
            });
            return renderToStaticMarkup(
              h(QueryClientProvider, { client: queries },
                h(MemoryRouter, null, h(ShipmentsPage))));
          }
        `;
      },
    }],
  });
  ({ renderDetail, renderList } = await vite.ssrLoadModule('/shipment-detail-test.js'));
});

after(async () => { await vite?.close(); });

test('shipment detail displays address notes and the available shipment pins', () => {
  const html = renderDetail({
    ...detail,
    shipment: {
      ...detail.shipment,
      sender: { ...detail.shipment.sender, latitude: 0, longitude: 105.8542, addressNote: 'Tầng 2, ngõ 12' },
      recipient: { ...detail.shipment.recipient, addressNote: 'Cổng bên phải' },
    },
  });
  assert.match(html, /Ghi chú địa chỉ chi tiết/);
  assert.match(html, /Tầng 2, ngõ 12/);
  assert.match(html, /Cổng bên phải/);
  assert.match(html, /aria-label="Bản đồ điểm gửi và nhận"/);
  assert.match(html, /0\.00000, 105\.85420/);
  assert.doesNotMatch(renderDetail(detail), /aria-label="Bản đồ điểm gửi và nhận"/);
});

for (const [sourceStatus, label] of [
  ['DELIVERED', 'Đã giao hàng'],
  ['DELIVERY_FAILED', 'Giao hàng thất bại'],
]) {
  test(`shipment detail localizes ${sourceStatus} in the status card and timeline`, () => {
    const html = renderDetail({
      ...detail,
      tracking: {
        availability: 'AVAILABLE', sourceStatus, updatedAt: shipment.createdAt, errorCode: null,
        events: [{ sourceStatus, occurredAt: shipment.createdAt, area: null }],
      },
    });
    assert.equal(html.split(`>${label}<`).length - 1, 2, `expected ${label} in both places`);
    assert.doesNotMatch(html, new RegExp(`>${sourceStatus}<`));
  });
}

test('shipment detail explains why a parcel out for delivery cannot be cancelled', () => {
  const html = renderDetail({
    ...detail,
    shipment: { ...detail.shipment, syncStatus: 'SYNCED', cancellationStatus: 'NONE' },
    tracking: { ...detail.tracking, availability: 'AVAILABLE', sourceStatus: 'OUT_FOR_DELIVERY' },
  });
  assert.match(html, /Đơn hàng đang được giao cho người nhận hoặc đã hoàn tất nên không thể hủy\./);
  assert.doesNotMatch(html, />Yêu cầu hủy<\/button>/);
  assert.match(html, />Đã tiếp nhận vận chuyển</);
});

test('a failed delivery can still be cancelled', () => {
  const html = renderDetail({
    ...detail,
    shipment: { ...detail.shipment, cancellationStatus: 'NONE' },
    tracking: { ...detail.tracking, availability: 'AVAILABLE', sourceStatus: 'DELIVERY_FAILED' },
  });
  assert.match(html, /Yêu cầu hủy<\/button>/);
});

test('chi tiết vận đơn hiển thị người trả cước, COD và số tiền thu người nhận', () => {
  const html = renderDetail({
    ...detail,
    shipment: { ...shipment, shippingPayer: 'RECIPIENT', codAmount: '150000', recipientCollectAmount: '175000' },
  });
  assert.match(html, />Người trả cước</);
  assert.match(html, />Người nhận</);
  assert.match(html, />Tiền thu hộ \(COD\)</);
  assert.match(html, />150\.000\s*₫</);
  assert.match(html, />Tổng tiền thu người nhận</);
  assert.match(html, />175\.000\s*₫</);
});

test('danh sách vận đơn hiển thị số tiền thu trên bảng và thẻ di động', () => {
  const html = renderList({
    ...shipment, recipientName: shipment.recipient.name, recipientPhone: shipment.recipient.phone,
    shippingPayer: 'RECIPIENT', codAmount: '150000', recipientCollectAmount: '175000',
  });
  for (const label of ['Người trả cước', 'Tiền thu hộ (COD)', 'Tổng tiền thu người nhận']) {
    assert.equal(html.split(label).length - 1, 2);
  }
  assert.equal((html.match(/175\.000\s*₫/g) ?? []).length, 2);
});
