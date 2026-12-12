import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { after, before, test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { detail, shipment } from './fixtures/shipment-receipt.mjs';

const client = new URL('../../client/', import.meta.url);
const require = createRequire(new URL('package.json', client));
let vite;
let renderDetail;

before(async () => {
  const { createServer } = await import(pathToFileURL(require.resolve('vite')).href);
  vite = await createServer({
    root: fileURLToPath(client),
    server: { middlewareMode: true, watch: null, ws: false },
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
        `;
      },
    }],
  });
  ({ renderDetail } = await vite.ssrLoadModule('/shipment-detail-test.js'));
});

after(async () => { await vite?.close(); });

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
