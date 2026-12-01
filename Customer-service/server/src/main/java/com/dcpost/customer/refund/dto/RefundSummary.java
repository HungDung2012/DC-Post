package com.dcpost.customer.refund.dto;
import com.dcpost.customer.refund.model.RefundStatus;
import java.math.BigDecimal;
import java.time.Instant;
public record RefundSummary(long refundId,long paymentId,long shipmentId,String trackingCode,
 BigDecimal amount,String currency,RefundStatus status,Instant createdAt,Instant refundedAt,String failureReason) {}
