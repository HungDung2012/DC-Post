BEGIN;

DROP INDEX idx_shipment_idemp_lookup;
DROP TABLE shipment_idempotency_records;
DROP TABLE customer_parcel_details;

DELETE FROM shipment_statuses WHERE status_code IN ('DELIVERY_FAILED', 'CANCELLED');

DROP INDEX idx_shipments_ext_customer_created;
ALTER TABLE shipments
    DROP COLUMN updated_at,
    DROP COLUMN created_at,
    DROP COLUMN drop_off_warehouse_id,
    DROP COLUMN pickup_method,
    DROP COLUMN external_customer_id,
    DROP COLUMN source_type,
    ALTER COLUMN order_id SET NOT NULL;

ALTER TABLE warehouses DROP COLUMN is_drop_off;

COMMIT;
