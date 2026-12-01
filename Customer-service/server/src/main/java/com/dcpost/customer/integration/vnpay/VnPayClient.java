package com.dcpost.customer.integration.vnpay;

import java.math.BigDecimal;
import java.time.Instant;

public interface VnPayClient {
    String merchantCode();
    String createPaymentUrl(PaymentRequest request);
    record PaymentRequest(String reference, BigDecimal amount, String merchantCode, String providerCreatedDate,
            Instant expiresAt, String clientIp) {}
}
