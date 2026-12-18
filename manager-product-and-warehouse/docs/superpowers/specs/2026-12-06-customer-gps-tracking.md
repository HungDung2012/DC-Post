# Customer GPS tracking bridge

User request: show Customer the location of their shipment, reusing Admin's GPS
records persisted by the existing Kafka consumer. The user hands implementation
choices to the agent and forbids new DB tables; no further approval is needed for
this reversible, explicitly requested integration. Existing dirty changes belong
to the previous remediation and must be preserved.

## Design and binding contracts

Use authenticated Customer polling every 15 seconds and latest DB GPS; keep Kafka
and fleet WebSocket in Admin. Customer has no need for fleet-wide data or broker
access. Do not expose coordinates through public tracking. Reuse vanilla Leaflet
for React 19 compatibility, since Admin's React Leaflet version targets React 18.

The repository has no parcel assignment flow. Add only the bridge needed for GPS:
Admin validates an active user/profile/role, then assigns the parcel in Warehouse.
Reuse Warehouse `shipments.shipper_id`, explicitly Admin user IDs only for
CUSTOMER_PARCEL. ORDER's existing local user semantics remain intact. No synthetic
orders, copied Admin shipments, new tables, columns, or direct cross-DB reads.

### Warehouse (existing internal X-API-Key / INTERNAL_API_KEY)

1. Existing `GET /api/v1/internal/shipments/tracking/:tracking_code` keeps its flat
   public-compatible fields and additionally exposes `external_customer_id` and
   `shipper_user_id` (nullable). Use a private DTO so the public route stays clean.
2. `PUT /api/v1/internal/shipments/submissions/:tracking_code/shipper`, body
   `{shipper_user_id: positiveInt32}`. Trusted Admin must validate this foreign
   identity first. Usecase locks CUSTOMER_PARCEL row, rejects unknown/ORDER/
   DELIVERED/RETURNED/CANCELLED, updates assignment only; repeat same ID is safe.
   Return flat private tracking DTO with the resulting assignment. No status scan
   or inventory side effect. Body must contain positive ID; no implicit clearing.

### Admin

- Configuration: `WAREHOUSE_BASE_URL` default `http://localhost:8082`,
  `WAREHOUSE_API_KEY` equals Warehouse INTERNAL_API_KEY;
  `CUSTOMER_GPS_API_KEY` is a distinct server-to-server secret shared with Customer.
  Missing config fails GPS/assignment endpoints safely, not existing Admin startup.
- `PUT /api/v1/admin/shipments/:tracking_code/shipper` (Admin JWT), same body. Validate
  positive int32 USER ID (not shipper profile ID), active account + Shipper role +
  nondeleted profile; then call Warehouse. Show a small assignment form on Admin
  tracking page, select Shipper from existing directory. No fake order creation.
- `GET /api/v1/internal/shipments/:tracking_code/location?customer_id=<positiveInt64>`
  with `X-API-Key=CUSTOMER_GPS_API_KEY`. Fresh Warehouse private lookup each request;
  require tracking code + external owner match before reading any GPS. Never use
  the existing fleet-wide endpoint for Customer. Bound DB/HTTP calls and JSON size.
- Response: `{tracking_code,external_customer_id,current_status,availability,
  location}`. Availability: AVAILABLE, NOT_ASSIGNED, NOT_IN_TRANSIT, NO_LOCATION,
  COMPLETED. Only IN_TRANSIT / OUT_FOR_DELIVERY may contain coordinates. Terminal
  states return COMPLETED without coordinates; unavailable/invalid source uses
  proper error status. Missing/disabled/deleted/non-Shipper assignee has no GPS.
- `location` null or `{latitude,longitude,accuracy_m,recorded_at,received_at}`;
  no full name, phone, plate, area, user IDs, fleet list or shipment recipient PII.
  Use latest canonical row already maintained by Kafka. Responses no-store.

### Customer

- New separate config `ADMIN_GPS_BASE_URL` default `http://localhost:8080`,
  `ADMIN_GPS_API_KEY` equals Admin CUSTOMER_GPS_API_KEY. Keep shippingBaseUrl pointing
  to Warehouse. Docker default uses host.docker.internal for host Admin.
- `GET /api/v1/customer/shipments/{id}/gps` accepts persisted local numeric shipment
  ID. Authenticate CUSTOMER and find by customer ID before any upstream request;
  other owner's ID returns 404, no network call. GPS is read outside DB transaction.
- Local confirmed cancellation / terminal snapshot -> COMPLETED. Not synced ->
  NOT_SYNCED. Upstream failure -> UNAVAILABLE with no coordinates. Validate code,
  persisted owner echo, status, shape, coordinate bounds, timestamps and null rules.
- Browser DTO `{availability,sourceStatus,location}`; location camelCase fields
  `latitude,longitude,accuracyM,recordedAt,receivedAt`. Add STALE when recordedAt is
  older than 120 seconds; show last known position explicitly, never fake a point.
  No raw Admin/owner IDs in browser response. No-store.
- Owner-scoped detail map query, abort on unmount; no hidden-tab polling or automatic
  retry loop. Active GPS 15s, missing assignment/not synced/upstream unavailable
  30s, completed/auth/404/429 stop. Public timeline remains public-only. Map can
  load lazily, marker uses actual coordinates (including 0), shows timestamp and
  stale/no-location/offline states. No route/ETA or geocoded warehouse invention.

## Validation

TDD RED->GREEN for Go bridge assignment/auth/owner+terminal filtering; Java owner
authorization/adapter validation/staleness/failure; frontend polling/privacy and
coordinate presentation logic. Run Go test ./... -count=1 both modules, Maven server
install + Customer unit suite, relevant frontend tests and all changed builds,
Compose validation, diff check. Independent final review. No live DB/Kafka/browser
capacity claims; user-run instructions cover required secrets/assignment/status.
