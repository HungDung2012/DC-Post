package com.dcpost.customer.dashboard;
import com.dcpost.customer.dashboard.service.DashboardService;
import com.dcpost.customer.dashboard.repository.DashboardRepository;
import java.time.*;
import java.math.BigDecimal;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
class DashboardServiceTest {
 /** Uses vietnam midnight and zero fills only real local counts. */
 @Test void Test_usesVietnamMidnightAndZeroFillsOnlyRealLocalCounts_001() {
  var repository=mock(DashboardRepository.class);
  var from=Instant.parse("2026-11-24T17:00:00Z"); var before=Instant.parse("2026-12-01T17:00:00Z");
  when(repository.count(42,from,before)).thenReturn(3L);
  when(repository.paidTotal(42,from,before)).thenReturn(new BigDecimal("50000"));
  when(repository.createdCounts(42,from,before)).thenReturn(Map.of(LocalDate.parse("2026-12-01"),3L));
  when(repository.recent(42,from,before)).thenReturn(List.of());
  var service=new DashboardService(repository,Clock.fixed(Instant.parse("2026-12-01T01:00:00Z"),ZoneOffset.UTC));
  var response=service.get(42,7);
  assertThat(response.createdFrom()).isEqualTo(from); assertThat(response.createdBefore()).isEqualTo(before);
  assertThat(response.totalShipments()).isEqualTo(3); assertThat(response.createdSeries()).hasSize(7);
  assertThat(response.createdSeries().getFirst().count()).isZero();
  assertThat(response.createdSeries().getLast().count()).isEqualTo(3);
  assertThat(response.paidShippingFee()).isEqualByComparingTo("50000");
  assertThat(response.shippingMetricsAvailability()).isEqualTo("UNAVAILABLE");
 }
 /** Rejects unbounded range before reading. */
 @Test void Test_rejectsUnboundedRangeBeforeReading_001() {
  var repository=mock(DashboardRepository.class);
  assertThatThrownBy(()->new DashboardService(repository,Clock.systemUTC()).get(42,365)).hasMessage("INVALID_DASHBOARD_RANGE");
  verifyNoInteractions(repository);
 }

 @Test void includesShippingMetricsContractEvenWhenUnavailable() {
  var repository=mock(DashboardRepository.class);
  when(repository.createdCounts(anyLong(),any(),any())).thenReturn(Map.of());
  when(repository.recent(anyLong(),any(),any())).thenReturn(List.of());
  var response=new DashboardService(repository,Clock.systemUTC()).get(42,7);
  var json=new com.fasterxml.jackson.databind.ObjectMapper().findAndRegisterModules().valueToTree(response);
  assertThat(json.has("shippingMetrics")).isTrue(); assertThat(json.path("shippingMetrics").isNull()).isTrue();
 }

 @Test void fetchesShippingMetricsForSameOwnerAndVietnamWindow() {
  var repository=mock(DashboardRepository.class);var shipping=mock(com.dcpost.customer.integration.shipping.ShippingClient.class);
  var from=Instant.parse("2026-11-24T17:00:00Z");var before=Instant.parse("2026-12-01T17:00:00Z");
  when(repository.createdCounts(42,from,before)).thenReturn(Map.of());when(repository.recent(42,from,before)).thenReturn(List.of());
  var metrics=new com.dcpost.customer.integration.shipping.dto.ShippingMetrics(4,1,1,1,0,1);
  when(shipping.getCustomerSummary(42,from,before)).thenReturn(metrics);
  var response=new DashboardService(repository,Clock.fixed(Instant.parse("2026-12-01T01:00:00Z"),ZoneOffset.UTC),shipping).get(42,7);
  assertThat(response.shippingMetricsAvailability()).isEqualTo("AVAILABLE");assertThat(response.shippingMetrics()).isEqualTo(metrics);
 }
 @Test void dependencyFailureLeavesLocalDashboardAvailable() {
  var repository=mock(DashboardRepository.class);var shipping=mock(com.dcpost.customer.integration.shipping.ShippingClient.class);
  when(repository.createdCounts(anyLong(),any(),any())).thenReturn(Map.of());when(repository.recent(anyLong(),any(),any())).thenReturn(List.of());
  when(repository.count(anyLong(),any(),any())).thenReturn(8L);
  when(shipping.getCustomerSummary(anyLong(),any(),any())).thenThrow(new com.dcpost.customer.integration.common.IntegrationException(com.dcpost.customer.integration.common.IntegrationException.Kind.READ_TIMEOUT,false));
  var response=new DashboardService(repository,Clock.systemUTC(),shipping).get(42,7);
  assertThat(response.shippingMetricsAvailability()).isEqualTo("UNAVAILABLE");assertThat(response.shippingMetrics()).isNull();assertThat(response.totalShipments()).isEqualTo(8);
 }
}
