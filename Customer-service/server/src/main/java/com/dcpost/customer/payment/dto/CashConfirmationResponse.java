package com.dcpost.customer.payment.dto;

import java.math.BigDecimal;
import java.time.Instant;
import com.dcpost.customer.payment.model.PaymentStatus;

public record CashConfirmationResponse(long paymentId, long shipmentId, BigDecimal amount,
        PaymentStatus paymentStatus, String receiptReference, boolean requiresCoordination, Instant paidAt) {}
