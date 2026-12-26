BEGIN;

CREATE INDEX idx_shipment_idemp_lookup ON shipment_idempotency_records (operation_type, tracking_code, idempotency_key);
DROP INDEX idx_shipment_idemp_submission;
DROP INDEX idx_shipment_items_shipment_id;
DROP INDEX idx_shipments_order_id;
DROP INDEX idx_refunds_payment_id;
DROP INDEX idx_payments_order_id;
DROP INDEX idx_order_history_order_change;
DROP INDEX idx_order_items_order_id;

COMMIT;
