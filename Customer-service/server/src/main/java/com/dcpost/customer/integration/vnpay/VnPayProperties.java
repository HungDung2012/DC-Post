package com.dcpost.customer.integration.vnpay;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "customer.vnpay")
public record VnPayProperties(String tmnCode, String hashSecret, String paymentUrl, String returnUrl) {
    @Override public String toString() { return "VnPayProperties[redacted]"; }
}
