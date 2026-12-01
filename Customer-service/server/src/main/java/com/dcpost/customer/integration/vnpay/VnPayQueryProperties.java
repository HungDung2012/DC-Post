package com.dcpost.customer.integration.vnpay;
import org.springframework.boot.context.properties.ConfigurationProperties;
@ConfigurationProperties("customer.vnpay")
public record VnPayQueryProperties(String apiUrl, String queryIp) {}
