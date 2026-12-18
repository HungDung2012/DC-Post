package com.dcpost.customer.dashboard.dto;
import java.math.BigDecimal;
import java.time.*;
import java.util.List;
public record DashboardResponse(String timezone, LocalDate fromDate, LocalDate toDate,
 Instant createdFrom, Instant createdBefore, long totalShipments, BigDecimal paidShippingFee,
 String currency, List<DailyCount> createdSeries, List<RecentShipment> recentShipments,
 String shippingMetricsAvailability, com.dcpost.customer.integration.shipping.dto.ShippingMetrics shippingMetrics) {
 public record DailyCount(LocalDate date,long count) {}
 public record RecentShipment(long shipmentId,String trackingCode,String recipientName,Instant createdAt) {}
}
