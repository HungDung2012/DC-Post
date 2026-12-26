DROP TABLE shipment_assignment_offers;
DROP INDEX idx_operations_offered_shipper;

ALTER TABLE shipment_operations
    DROP COLUMN assignment_status,
    DROP COLUMN offered_shipper_id,
    DROP COLUMN offered_at;
