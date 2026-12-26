BEGIN;

ALTER TABLE warehouses ADD COLUMN is_drop_off BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE shipments
    ALTER COLUMN order_id DROP NOT NULL,
    ADD COLUMN source_type VARCHAR(32) NOT NULL DEFAULT 'ORDER',
    ADD COLUMN external_customer_id BIGINT NULL,
    ADD COLUMN pickup_method VARCHAR(32) NULL,
    ADD COLUMN drop_off_warehouse_id INTEGER NULL,
    ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

UPDATE shipments s
SET updated_at = GREATEST(s.delivered_at, last_scan.scanned_at)
FROM (
    SELECT shipment_id, MAX(scanned_at) AS scanned_at
    FROM shipment_tracking_events
    GROUP BY shipment_id
) last_scan
WHERE s.shipment_id = last_scan.shipment_id;

CREATE INDEX idx_shipments_ext_customer_created ON shipments (external_customer_id, created_at DESC);

INSERT INTO shipment_statuses (status_code, status_name) VALUES
    ('DELIVERY_FAILED', 'Giao thất bại'),
    ('CANCELLED', 'Đã hủy')
ON CONFLICT (status_code) DO NOTHING;

CREATE TABLE customer_parcel_details (
    shipment_id INTEGER PRIMARY KEY,
    sender_name VARCHAR(255) NOT NULL,
    sender_phone VARCHAR(50) NOT NULL,
    sender_address TEXT NOT NULL,
    recipient_name VARCHAR(255) NOT NULL,
    recipient_phone VARCHAR(50) NOT NULL,
    recipient_address TEXT NOT NULL,
    weight_kg DECIMAL(10, 3) NOT NULL DEFAULT 0,
    length_cm DECIMAL(10, 2) NOT NULL DEFAULT 0,
    width_cm DECIMAL(10, 2) NOT NULL DEFAULT 0,
    height_cm DECIMAL(10, 2) NOT NULL DEFAULT 0,
    note TEXT NOT NULL DEFAULT '',
    items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE shipment_idempotency_records (
    record_id SERIAL PRIMARY KEY,
    operation_type VARCHAR(32) NOT NULL,
    tracking_code VARCHAR(255) NOT NULL,
    idempotency_key VARCHAR(128) NOT NULL,
    payload_hash VARCHAR(64) NOT NULL,
    outcome VARCHAR(32) NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_shipment_idemp_op_track_key UNIQUE (operation_type, tracking_code, idempotency_key)
);

CREATE INDEX idx_shipment_idemp_lookup ON shipment_idempotency_records (operation_type, tracking_code, idempotency_key);

COMMIT;
