# Internal canonical shipment reads

Configure `INTERNAL_WAREHOUSE_READ_API_KEY` with a distinct service secret and send it
as `X-API-Key`. This credential has only `SHIPMENT_READ`; existing counter/cashier
credentials cannot read shipments. Missing or invalid credentials return 401;
credentials without this permission return 403.

- `GET /api/v1/internal/shipments?q=&page=0&size=20&customerId=9`
  returns `{items,totalElements,totalPages,page,size}`. Pages are zero based, size
  is 1–100, and optional customerId is positive. Results sort by createdAt and id
  descending. Search matches tracking code, sender/recipient name and phone using
  literal case-insensitive substring matching for textual names/codes.
- `GET /api/v1/internal/shipments/by-tracking/{trackingCode}` returns one item,
  or 404 if absent.
- `POST /api/v1/internal/shipments/batch` accepts
  `{"trackingCodes":["DC-001","DC-002"]}` and returns `{items}`. Supply 1–100 unique,
  nonblank codes, each at most 255 characters. Unknown codes are omitted; batch
  order is unspecified. Invalid inputs return 400.

Every item is `{customerId,shipment}`. `customerId` may be null for counter parcels;
`shipment` is the existing ShipmentDetailResponse.Snapshot, including contacts,
parcel dimensions, items, transport fee, payment/pickup method, creation and sync/
cancellation fields. These endpoints read only local Customer data, with no
outbound integrations or shipment-status enrichment. Customer entities, migrations,
and existing APIs are unchanged.
