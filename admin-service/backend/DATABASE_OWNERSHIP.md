# Admin database ownership

Run Admin against its own PostgreSQL database (`DB_NAME=shipment_admin`,
`DB_SCHEMA_MODE=standalone`). It can use the same PostgreSQL server as the warehouse
service, with a separate database and database credentials. Warehouse migrations
continue to own `dc_post`.

Admin's GORM models and seeded statuses differ from warehouse tables, including
order/customer IDs and status history timestamps. They are not a shared schema
contract. `Connect`, `Migrate`, and `Seed` reject `DB_NAME=dc_post` or a mode other
than `standalone`. Before exposing a connected database, and again before
migration and seed, Admin inspects the active database
for warehouse schema columns and fails closed if they exist or metadata cannot be
read. An empty standalone database remains supported. No schema is renamed,
converted, or repaired automatically.

`DB_SCHEMA_MODE=shared` is currently unsupported and deliberately refuses startup.
Supporting it requires a separately agreed ownership/identity migration and
compatible Admin queries; selecting that mode does not enable shared integration.
The application must not be pointed at the warehouse database to try to repair a
startup error. No existing local database is changed by this code change.
