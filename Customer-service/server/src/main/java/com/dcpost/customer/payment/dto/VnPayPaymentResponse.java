package com.dcpost.customer.payment.dto;

import java.time.Instant;

public record VnPayPaymentResponse(long paymentId, String paymentUrl, Instant expiresAt) {}
