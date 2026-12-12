ALTER TABLE shipments
    ADD COLUMN shipping_payer VARCHAR(20) NOT NULL DEFAULT 'SENDER' AFTER payment_method,
    ADD COLUMN cod_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER shipping_payer,
    ADD CONSTRAINT ck_shipments_payer CHECK (shipping_payer IN ('SENDER', 'RECIPIENT')),
    ADD CONSTRAINT ck_shipments_cod CHECK (cod_amount >= 0 AND cod_amount = FLOOR(cod_amount)),
    ADD CONSTRAINT ck_shipments_recipient_cash CHECK (shipping_payer <> 'RECIPIENT' OR payment_method = 'CASH');
