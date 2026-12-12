ALTER TABLE shipment_operations
    ADD COLUMN assignment_status VARCHAR(32) NOT NULL DEFAULT 'UNASSIGNED',
    ADD COLUMN offered_shipper_id INTEGER NULL,
    ADD COLUMN offered_at TIMESTAMPTZ NULL;

UPDATE shipment_operations SET assignment_status = 'ACCEPTED' WHERE shipper_id IS NOT NULL;

CREATE TABLE shipment_assignment_offers (
    offer_id SERIAL PRIMARY KEY,
    shipment_id INTEGER NOT NULL,
    shipper_id INTEGER NOT NULL,
    status VARCHAR(32) NOT NULL,
    decline_reason TEXT NOT NULL DEFAULT '',
    offered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    responded_at TIMESTAMPTZ NULL
);

CREATE INDEX idx_offers_shipment ON shipment_assignment_offers (shipment_id, status);
CREATE INDEX idx_offers_shipper ON shipment_assignment_offers (shipper_id, status);
CREATE INDEX idx_operations_offered_shipper ON shipment_operations (offered_shipper_id);
