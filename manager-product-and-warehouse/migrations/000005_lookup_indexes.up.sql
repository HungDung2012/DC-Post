BEGIN;

CREATE INDEX idx_order_items_order_id ON order_items (order_id);
CREATE INDEX idx_order_history_order_change ON order_status_history (order_id, change_at);
CREATE INDEX idx_payments_order_id ON payments (order_id);
CREATE INDEX idx_refunds_payment_id ON refunds (payment_id);
CREATE INDEX idx_shipments_order_id ON shipments (order_id);
CREATE INDEX idx_shipment_items_shipment_id ON shipment_items (shipment_id);

-- SUBMIT reads by operation and key across tracking codes; the unique key
-- remains responsible for exact operation/tracking/key identity.
CREATE INDEX idx_shipment_idemp_submission ON shipment_idempotency_records (operation_type, idempotency_key);
DROP INDEX idx_shipment_idemp_lookup;

COMMIT;
