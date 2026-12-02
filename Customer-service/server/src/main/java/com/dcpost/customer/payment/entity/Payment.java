package com.dcpost.customer.payment.entity;

import com.dcpost.customer.payment.model.PaymentStatus;
import com.dcpost.customer.shipment.model.PaymentMethod;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.Objects;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "payments")
public class Payment {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "payment_id")
    private Long id;
    @Column(name = "shipment_id", nullable = false, updatable = false)
    private long shipmentId;
    @Column(nullable = false, precision = 15, scale = 2, updatable = false)
    private BigDecimal amount;
    @Enumerated(EnumType.STRING) @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "payment_method", nullable = false, length = 20, updatable = false)
    private PaymentMethod paymentMethod;
    @Enumerated(EnumType.STRING) @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "payment_status", nullable = false, length = 30)
    private PaymentStatus status;
    @Column(name = "transaction_ref", length = 100, updatable = false)
    private String transactionRef;
    @Column(name = "provider_transaction_id", length = 100)
    private String providerTransactionId;
    @Column(name = "response_code", length = 10)
    private String responseCode;
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
    @Column(name = "paid_at")
    private Instant paidAt;
    @Column(name = "merchant_code", length = 8, updatable = false)
    private String merchantCode;
    @Column(name = "provider_created_date", length = 14, columnDefinition = "CHAR(14)", updatable = false)
    private String providerCreatedDate;
    @Column(name = "provider_transaction_status", length = 2)
    private String providerTransactionStatus;
    @Column(name = "expires_at", updatable = false)
    private Instant expiresAt;
    @Column(name = "next_check_at")
    private Instant nextCheckAt;

    protected Payment() {}

    public Payment(long shipmentId, BigDecimal amount, PaymentMethod method, String transactionRef,
            String merchantCode, String providerCreatedDate, Instant expiresAt, Instant now) {
        if (shipmentId <= 0) throw new IllegalArgumentException("Shipment ID must be positive");
        if (amount == null || amount.signum() < 0 || amount.stripTrailingZeros().scale() > 0
                || amount.compareTo(new BigDecimal("9999999999999")) > 0)
            throw new IllegalArgumentException("Payment amount must be whole nonnegative VND within DECIMAL(15,2)");
        this.paymentMethod = Objects.requireNonNull(method, "Payment method is required");
        this.createdAt = Objects.requireNonNull(now, "Creation time is required");
        if (method == PaymentMethod.VNPAY) {
            if (transactionRef == null || !transactionRef.matches("[A-Za-z0-9]{1,100}")
                    || merchantCode == null || !merchantCode.matches("[A-Za-z0-9]{8}")
                    || providerCreatedDate == null || !providerCreatedDate.matches("[0-9]{14}")
                    || expiresAt == null || !expiresAt.isAfter(now))
                throw new IllegalArgumentException("VNPay attempt requires reference, merchant, original date and future expiry");
            LocalDateTime.parse(providerCreatedDate, DateTimeFormatter.ofPattern("uuuuMMddHHmmss")
                    .withResolverStyle(ResolverStyle.STRICT));
        }
        this.shipmentId = shipmentId; this.amount = amount; this.transactionRef = transactionRef;
        this.merchantCode = merchantCode; this.providerCreatedDate = providerCreatedDate;
        this.expiresAt = expiresAt; this.nextCheckAt = expiresAt;
        this.status = PaymentStatus.PENDING; this.updatedAt = now;
    }

    public void recordVerifiedResult(PaymentStatus result, String response, String providerStatus,
            String providerId, Instant paidTime, Instant now) {
        if (status == PaymentStatus.PAID) return;
        status = Objects.requireNonNull(result);
        responseCode = response;
        providerTransactionStatus = providerStatus;
        providerTransactionId = providerId;
        paidAt = result == PaymentStatus.PAID ? Objects.requireNonNull(paidTime) : null;
        nextCheckAt = result == PaymentStatus.UNKNOWN || result == PaymentStatus.PENDING ? now.plusSeconds(300) : null;
        updatedAt = now;
    }

    public void deferCheck(Instant next, Instant now) { nextCheckAt = next; updatedAt = now; }

    public Long getId() { return id; }
    public long getShipmentId() { return shipmentId; }
    public BigDecimal getAmount() { return amount; }
    public PaymentMethod getPaymentMethod() { return paymentMethod; }
    public PaymentStatus getStatus() { return status; }
    public String getTransactionRef() { return transactionRef; }
    public String getProviderTransactionId() { return providerTransactionId; }
    public String getResponseCode() { return responseCode; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Instant getPaidAt() { return paidAt; }
    public String getMerchantCode() { return merchantCode; }
    public String getProviderCreatedDate() { return providerCreatedDate; }
    public String getProviderTransactionStatus() { return providerTransactionStatus; }
    public Instant getExpiresAt() { return expiresAt; }
    public Instant getNextCheckAt() { return nextCheckAt; }
}
