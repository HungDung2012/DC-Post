DROP INDEX idx_operations_pending_receive;
DROP TABLE shipment_transfer_legs;

ALTER TABLE shipment_operations
    DROP COLUMN pending_receive_warehouse_id,
    DROP COLUMN next_warehouse_id,
    DROP COLUMN destination_warehouse_id;
