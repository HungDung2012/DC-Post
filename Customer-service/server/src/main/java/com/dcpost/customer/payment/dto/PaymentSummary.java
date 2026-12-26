package com.dcpost.customer.payment.dto;

import java.math.BigDecimal;
import java.time.Instant;
import com.dcpost.customer.payment.model.PaymentStatus;
import com.dcpost.customer.shipment.model.PaymentMethod;

public record PaymentSummary(Long paymentId, long shipmentId, String trackingCode, BigDecimal amount,
        PaymentMethod paymentMethod, PaymentStatus paymentStatus, String transactionRef,
        Instant createdAt, Instant updatedAt, Instant paidAt, Instant expiresAt) {}
