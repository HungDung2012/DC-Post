package com.dcpost.customer.integration.vnpay;
import java.math.BigDecimal;
import java.time.Instant;
public interface VnPayQueryClient {
    record QueryRequest(String reference, String merchantCode, String providerCreatedDate, String providerTransactionId) {}
    record QueryResult(String reference, String merchantCode, BigDecimal amount, String responseCode,
            String transactionType, String transactionStatus, String providerTransactionId, Instant paidAt) {}
    QueryResult query(QueryRequest request);
}
