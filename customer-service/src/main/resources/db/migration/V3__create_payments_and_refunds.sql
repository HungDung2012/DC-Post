-- Keep financial history separate from shipment synchronization and shipping status.
CREATE TABLE payments (
    payment_id BIGINT NOT NULL AUTO_INCREMENT,
    shipment_id BIGINT NOT NULL,
    amount DECIMAL(15,2) NOT NULL,
    payment_method VARCHAR(20) NOT NULL,
    payment_status VARCHAR(30) NOT NULL,
    transaction_ref VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
    provider_transaction_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
    response_code VARCHAR(10) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    paid_at DATETIME(6) NULL,
    -- Snapshot the original merchant and pay CreateDate: query/refund reuse them.
    -- CASH does not have VNPay metadata. Never store the merchant secret here.
    merchant_code VARCHAR(8) CHARACTER SET ascii COLLATE ascii_bin NULL,
    provider_created_date CHAR(14) CHARACTER SET ascii COLLATE ascii_bin NULL,
    -- API response code and provider transaction status have different meanings.
    provider_transaction_status VARCHAR(2) NULL,
    -- Local expiry schedules reconciliation; it does not prove nonpayment.
    expires_at DATETIME(6) NULL,
    next_check_at DATETIME(6) NULL,
    PRIMARY KEY (payment_id),
    CONSTRAINT uq_payments_transaction_ref UNIQUE (transaction_ref),
    CONSTRAINT fk_payments_shipment FOREIGN KEY (shipment_id) REFERENCES shipments (shipment_id),
    CONSTRAINT ck_payments_amount CHECK (amount >= 0 AND amount = FLOOR(amount)),
    CONSTRAINT ck_payments_method CHECK (payment_method IN ('CASH', 'VNPAY')),
    CONSTRAINT ck_payments_status CHECK (payment_status IN ('PENDING', 'UNKNOWN', 'PAID', 'FAILED', 'EXPIRED')),
    CONSTRAINT ck_payments_vnpay_metadata CHECK (payment_method <> 'VNPAY' OR
        (transaction_ref IS NOT NULL AND LENGTH(transaction_ref) > 0
         AND merchant_code IS NOT NULL AND LENGTH(merchant_code) = 8
         AND provider_created_date IS NOT NULL AND provider_created_date REGEXP '^[0-9]{14}$')),
    INDEX ix_payments_shipment_status (shipment_id, payment_status),
    INDEX ix_payments_reconciliation (payment_status, next_check_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE refunds (
    refund_id BIGINT NOT NULL AUTO_INCREMENT,
    payment_id BIGINT NOT NULL,
    refund_amount DECIMAL(15,2) NOT NULL,
    refund_status VARCHAR(30) NOT NULL,
    request_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    -- The refund transaction ID must not overwrite the original payment ID.
    provider_transaction_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
    response_code VARCHAR(10) NULL,
    failure_reason VARCHAR(500) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    refunded_at DATETIME(6) NULL,
    provider_transaction_status VARCHAR(2) NULL,
    next_check_at DATETIME(6) NULL,
    -- Small request identity/date/result history; never whole payloads or secrets.
    request_metadata JSON NULL,
    PRIMARY KEY (refund_id),
    CONSTRAINT uq_refunds_payment UNIQUE (payment_id),
    CONSTRAINT uq_refunds_request UNIQUE (request_id),
    CONSTRAINT fk_refunds_payment FOREIGN KEY (payment_id) REFERENCES payments (payment_id),
    CONSTRAINT ck_refunds_amount CHECK (refund_amount >= 0 AND refund_amount = FLOOR(refund_amount)),
    CONSTRAINT ck_refunds_status CHECK (refund_status IN ('PENDING', 'PROCESSING', 'SUCCESS', 'FAILED')),
    CONSTRAINT ck_refunds_request CHECK (request_id REGEXP '^[A-Za-z0-9]{1,32}$'),
    INDEX ix_refunds_reconciliation (refund_status, next_check_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
