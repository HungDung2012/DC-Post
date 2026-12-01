package com.dcpost.customer.refund.entity;

import com.dcpost.customer.refund.model.RefundStatus;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "refunds")
public class Refund {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "refund_id")
    private Long id;
    @Column(name = "payment_id", nullable = false, updatable = false)
    private long paymentId;
    @Column(name = "refund_amount", nullable = false, precision = 15, scale = 2, updatable = false)
    private BigDecimal refundAmount;
    @Enumerated(EnumType.STRING) @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "refund_status", nullable = false, length = 30)
    private RefundStatus status;
    @Column(name = "request_id", nullable = false, length = 32, updatable = false)
    private String requestId;
    @Column(name = "provider_transaction_id", length = 100)
    private String providerTransactionId;
    @Column(name = "response_code", length = 10)
    private String responseCode;
    @Column(name = "failure_reason", length = 500)
    private String failureReason;
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
    @Column(name = "refunded_at")
    private Instant refundedAt;
    @Column(name = "provider_transaction_status", length = 2)
    private String providerTransactionStatus;
    @Column(name = "next_check_at")
    private Instant nextCheckAt;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "request_metadata", columnDefinition = "JSON")
    private List<Map<String, String>> requestMetadata;

    protected Refund() {}

    public Refund(long paymentId, BigDecimal amount, String requestId, Instant now) {
        if (paymentId <= 0) throw new IllegalArgumentException("Payment ID must be positive");
        if (amount == null || amount.signum() < 0 || amount.stripTrailingZeros().scale() > 0
                || amount.compareTo(new BigDecimal("9999999999999")) > 0)
            throw new IllegalArgumentException("Refund amount must be whole nonnegative VND within DECIMAL(15,2)");
        if (requestId == null || !requestId.matches("[A-Za-z0-9]{1,32}"))
            throw new IllegalArgumentException("Refund request ID must contain 1 to 32 alphanumeric characters");
        this.paymentId = paymentId; this.refundAmount = amount; this.requestId = requestId;
        this.createdAt = Objects.requireNonNull(now, "Creation time is required"); this.updatedAt = now;
        this.nextCheckAt = now; this.status = RefundStatus.PENDING;
    }

    public Long getId() { return id; }
    public long getPaymentId() { return paymentId; }
    public BigDecimal getRefundAmount() { return refundAmount; }
    public RefundStatus getStatus() { return status; }
    public String getRequestId() { return requestId; }
    public String getProviderTransactionId() { return providerTransactionId; }
    public String getResponseCode() { return responseCode; }
    public String getFailureReason() { return failureReason; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Instant getRefundedAt() { return refundedAt; }
    public String getProviderTransactionStatus() { return providerTransactionStatus; }
    public Instant getNextCheckAt() { return nextCheckAt; }
    public List<Map<String, String>> getRequestMetadata() {
        return requestMetadata == null ? List.of() : requestMetadata.stream().map(Map::copyOf).toList();
    }
}
