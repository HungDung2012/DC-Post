ALTER TABLE shipment_operations
    ADD COLUMN destination_warehouse_id INTEGER NULL,
    ADD COLUMN next_warehouse_id INTEGER NULL,
    ADD COLUMN pending_receive_warehouse_id INTEGER NULL;

CREATE TABLE shipment_transfer_legs (
    leg_id SERIAL PRIMARY KEY,
    shipment_id INTEGER NOT NULL,
    sequence_no INTEGER NOT NULL,
    leg_type VARCHAR(32) NOT NULL,
    from_warehouse_id INTEGER NULL,
    to_warehouse_id INTEGER NULL,
    status VARCHAR(32) NOT NULL,
    shipper_id INTEGER NULL,
    completed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_transfer_legs_shipment ON shipment_transfer_legs (shipment_id, sequence_no);
CREATE INDEX idx_operations_pending_receive ON shipment_operations (pending_receive_warehouse_id);
