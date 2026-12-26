BEGIN;
-- This is deliberately a hard stop. Export/reconcile legacy SKU business records
-- and reservations before retiring them; never silently discard financial history.
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM orders) OR EXISTS (SELECT 1 FROM order_items)
 OR EXISTS (SELECT 1 FROM order_status_history) OR EXISTS (SELECT 1 FROM payments)
 OR EXISTS (SELECT 1 FROM refunds) OR EXISTS (SELECT 1 FROM shipment_items)
 OR EXISTS (SELECT 1 FROM inventory WHERE reserved_quantity <> 0)
 OR EXISTS (SELECT 1 FROM shipments WHERE source_type <> 'CUSTOMER_PARCEL' OR order_id IS NOT NULL)
 THEN RAISE EXCEPTION 'Ownership retirement blocked: back up and reconcile legacy SKU orders, finance, shipments and reserved stock first'; END IF;
 IF (EXISTS (SELECT 1 FROM customer_parcel_details) OR EXISTS (SELECT 1 FROM shipments))
 AND current_setting('dcpost.ownership_reconciled', true) IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Ownership retirement blocked: export existing parcel snapshots, verify every tracking code against Customer, and explicitly set dcpost.ownership_reconciled=true for this migration connection'; END IF;
END $$;
DROP TABLE customer_parcel_details;
DROP TABLE shipment_items;
DROP TABLE refunds;
DROP TABLE payments;
DROP TABLE order_status_history;
DROP TABLE order_items;
DROP TABLE orders;
DROP TABLE order_statuses;
ALTER TABLE shipments RENAME TO shipment_operations;
ALTER TABLE shipment_operations DROP COLUMN order_id;
ALTER TABLE shipment_operations DROP COLUMN cod_amount;
ALTER TABLE shipment_operations DROP COLUMN source_type;
ALTER TABLE shipment_operations DROP COLUMN external_customer_id;
ALTER TABLE shipment_operations DROP COLUMN pickup_method;
ALTER TABLE shipment_operations DROP COLUMN drop_off_warehouse_id;
ALTER TABLE shipment_operations RENAME COLUMN created_at TO accepted_at;
-- The former created_at was copied from Customer. Operational acceptance comes
-- from this service's first scan; rows without scans use the upgrade instant.
UPDATE shipment_operations operation
SET accepted_at = COALESCE((SELECT MIN(event.scanned_at)
 FROM shipment_tracking_events event WHERE event.shipment_id = operation.shipment_id), NOW());
ALTER TABLE shipment_tracking_events ADD COLUMN note TEXT NOT NULL DEFAULT '';
ALTER TABLE shipment_tracking_events ADD COLUMN assigned_shipper_id INTEGER NULL;
CREATE INDEX idx_operations_shipper ON shipment_operations (shipper_id,shipment_id);
CREATE INDEX idx_events_assigned_shipper ON shipment_tracking_events (assigned_shipper_id);
COMMIT;
