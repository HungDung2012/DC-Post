# Customer parcel GPS bridge

Set `WAREHOUSE_BASE_URL` (default `http://localhost:8082`) and
`WAREHOUSE_API_KEY` to Warehouse's `INTERNAL_API_KEY`. Set
`CUSTOMER_GPS_API_KEY` to Customer's `ADMIN_GPS_API_KEY`. The Customer key must be
nonempty and different from the Warehouse key. Missing/invalid configuration
disables the bridge with 503 while existing Admin startup remains unchanged.
Secrets belong on servers only, never in frontend environment variables.

On the Admin tracking page enter a Customer parcel tracking code and select an
active Shipper from the existing directory. The authenticated Admin action calls
`PUT /api/v1/admin/shipments/:code/shipper` with
`{"shipper_user_id":9}`. This is the Admin **user ID**, not the Shipper profile ID.
The bridge verifies an active user, Shipper role and nondeleted profile before
proxying the assignment to Warehouse. Unknown parcels return 404; ORDER parcels
and terminal parcels return 409. No Admin order/shipment copies or status changes
are created.

Customer calls
`GET /api/v1/internal/shipments/:code/location?customer_id=7` with
`X-API-Key: <CUSTOMER_GPS_API_KEY>`. Each request resolves Warehouse's fresh private
tracking response (Warehouse's standard `success`/`data` envelope) and verifies CUSTOMER_PARCEL, code and persisted owner before
reading Admin GPS. Only IN_TRANSIT and OUT_FOR_DELIVERY permit a location. Terminal
states DELIVERED/RETURNED/CANCELLED return COMPLETED; other states return
NOT_IN_TRANSIT; an absent assignment returns NOT_ASSIGNED; an inactive/missing
Shipper or invalid/missing GPS returns NO_LOCATION. Coordinates are allowed at 0.

The no-store JSON response contains only `tracking_code`, `external_customer_id`,
`current_status`, `availability` and nullable `location`. Location contains
`latitude`, `longitude`, nullable `accuracy_m`, `recorded_at`, `received_at`.
No Shipper ID, phone, route, speed, heading or fleet rows are exposed. Unknown
owners return 404; malformed private replies return 502; network/database errors
return 503. HTTP/DB operations have a request deadline, HTTP redirects are rejected
and upstream JSON is limited to 64 KiB. Customer determines staleness from time.

Existing Kafka persistence, fleet APIs and WebSocket flow are unchanged. Verify
with `go test ./... -count=1` in `backend` and `npm test` / `npm run build` in
`frontend`; these checks do not require a running database or Kafka.
