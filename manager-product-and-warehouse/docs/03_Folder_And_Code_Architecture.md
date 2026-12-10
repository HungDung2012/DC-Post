# Source architecture and service boundaries

Updated 2026-12-07. See the
[ownership specification](superpowers/specs/2026-12-07-service-data-ownership.md).

## Warehouse layout

All Warehouse source, tests, migrations, Docker configuration and frontend live
under manager-product-and-warehouse/. Customer and Admin remain separately owned
services with their own source roots and databases.

| Path | Responsibility |
|---|---|
| cmd/api/ | Construct database repositories, owner clients, usecases and HTTP server |
| cmd/api/main.go | Database/JWT/internal-key/owner URL and key configuration and dependency wiring |
| internal/domain/ | Local warehouse/stock/operation entities and repository interfaces |
| internal/usecase/ | Authorization, stock rules, Customer composition, processing transitions and reconciliation |
| internal/owner/ | Bounded authenticated Customer/Staff HTTP clients and canonical read DTOs |
| internal/repository/postgres/ | SQL only against Warehouse-owned tables; transactions and row locks |
| internal/delivery/http/router.go | Public, JWT staff and internal API-key route groups |
| internal/delivery/http/handler/ | Request validation, status/error mapping and response DTO serialization |
| internal/delivery/http/middleware/ | JWT/role checks, internal API-key checks and request handling |
| internal/dto/ and pkg/response/ | Wire contracts and standard success/error envelope |
| migrations/ | Released SQL history plus forward ownership retirement and tests |
| frontend/ | React/TypeScript staff console, API client, tests and Nginx |
| docs/ | Current requirements/contracts and migration guidance |

Use the actual route registry as the endpoint inventory. Historical order/payment
domain or DTO files that remain for compatibility/testing do not constitute active
features and must not acquire routes, SQL writes or new frontend controls.

## Dependency direction

HTTP handler -> usecase -> domain repository interface -> local PostgreSQL adapter.
Usecases also consume explicit owner HTTP clients. Canonical Customer read data
must not become a repository entity or database migration. No adapter queries
Customer/Admin schemas, shares their database handles or falls back to replicas.

The Warehouse owner client receives Customer camelCase snapshots as canonical
facts and exposes composition DTOs alongside local operation snake_case fields.
Preserve that explicit boundary instead of mutating Customer's schema/DTOs to fit
legacy Warehouse orders.

## Service clients and secrets

Warehouse: CUSTOMER_BASE_URL/CUSTOMER_READ_API_KEY and ADMIN_BASE_URL/ADMIN_API_KEY.
Admin: WAREHOUSE_BASE_URL/WAREHOUSE_API_KEY and INTERNAL_STAFF_API_KEY.
Customer config grants SHIPMENT_READ to authorized internal readers.
Keep keys server-side, require nonblank configured secrets, use timeouts, reject
unexpected/missing owner data and avoid logging contact/cargo or secrets.

Customer read endpoints use only Customer repositories. Admin staff reads use
only Admin identity repositories. This avoids recursive enrichment calls.

## Identity and UI boundaries

Admin owns staff authentication and profiles. Warehouse JWT STAFF/ADMIN access
and local warehouse membership are separate from Customer CUSTOMER sessions.
Any staff user_id crossing a service boundary is a logical Admin identity
reference, never Customer users.user_id.

Staff console parcel searches use /customer-parcels, not SKU /orders.
Shipper UI addresses shipment_id, uses canonical contacts/cargo/shipping_fee and
maps display statuses explicitly. Customer GPS rendering stays on its existing
authorized bridge; no Warehouse GPS table is introduced.
