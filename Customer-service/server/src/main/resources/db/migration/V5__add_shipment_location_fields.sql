ALTER TABLE shipments
    ADD COLUMN sender_lat DECIMAL(10,7) NULL AFTER sender_address,
    ADD COLUMN sender_lng DECIMAL(10,7) NULL AFTER sender_lat,
    ADD COLUMN sender_address_note VARCHAR(500) NULL AFTER sender_lng,
    ADD COLUMN recipient_lat DECIMAL(10,7) NULL AFTER recipient_address,
    ADD COLUMN recipient_lng DECIMAL(10,7) NULL AFTER recipient_lat,
    ADD COLUMN recipient_address_note VARCHAR(500) NULL AFTER recipient_lng,
    ADD CONSTRAINT ck_shipments_sender_coords CHECK (
        (sender_lat IS NULL AND sender_lng IS NULL)
        OR (sender_lat IS NOT NULL AND sender_lng IS NOT NULL
            AND sender_lat BETWEEN -90 AND 90 AND sender_lng BETWEEN -180 AND 180)
    ),
    ADD CONSTRAINT ck_shipments_recipient_coords CHECK (
        (recipient_lat IS NULL AND recipient_lng IS NULL)
        OR (recipient_lat IS NOT NULL AND recipient_lng IS NOT NULL
            AND recipient_lat BETWEEN -90 AND 90 AND recipient_lng BETWEEN -180 AND 180)
    );
