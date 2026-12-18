package com.dcpost.customer.publicapi;
import com.dcpost.customer.integration.shipping.*;
import com.dcpost.customer.integration.shipping.dto.*;
import com.dcpost.customer.integration.warehouse.*;
import com.dcpost.customer.integration.warehouse.dto.*;
import com.dcpost.customer.common.exception.ApiExceptionHandler;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.*;
import org.springframework.context.annotation.*;
import org.springframework.mock.web.MockServletContext;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import org.springframework.test.web.servlet.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.mockito.Mockito.*;
class PublicShippingApiTest {
 @Configuration @EnableWebMvc @ComponentScan("com.dcpost.customer.publicapi") @Import(ApiExceptionHandler.class)
 static class Config {
  @Bean com.dcpost.customer.integration.gps.AdminGpsClient gps(){return mock(com.dcpost.customer.integration.gps.AdminGpsClient.class);}
  @Bean ShippingClient shipping(){return mock(ShippingClient.class);}
  @Bean WarehouseClient warehouse(){return mock(WarehouseClient.class);}
 }
 AnnotationConfigWebApplicationContext context; MockMvc mvc; ShippingClient shipping; WarehouseClient warehouse;
 @BeforeEach void setup(){context=new AnnotationConfigWebApplicationContext();context.setServletContext(new MockServletContext());context.register(Config.class);context.refresh();shipping=context.getBean(ShippingClient.class);warehouse=context.getBean(WarehouseClient.class);mvc=org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup(context).build();}
 @AfterEach void close(){context.close();}
 @Test void returnsNumericDirectory() throws Exception {
  when(warehouse.getDropOffLocations()).thenReturn(List.of(new DropOffLocation("101","Branch","District")));
  mvc.perform(get("/api/v1/public/warehouses/drop-off")).andExpect(status().isOk()).andExpect(jsonPath("$.items[0].warehouseId").value(101)).andExpect(jsonPath("$.items[0].name").value("Branch"));
 }
 @Test void stripsPrivateDetails() throws Exception {
  when(shipping.getPublicTracking("DC123")).thenReturn(new ShipmentTracking("DC123","CREATED",Instant.parse("2026-12-01T00:00:00Z"),List.of(new ShipmentTracking.PublicEvent("CREATED",Instant.parse("2026-12-01T00:00:00Z"),"Area")),new ShipmentTracking.PrivateDetails("Secret","0900000000","Private address")));
  mvc.perform(get("/api/v1/public/tracking/DC123")).andExpect(status().isOk()).andExpect(jsonPath("$.trackingCode").value("DC123")).andExpect(jsonPath("$.privateDetails").doesNotExist()).andExpect(jsonPath("$..latitude").isEmpty()).andExpect(jsonPath("$..longitude").isEmpty()).andExpect(jsonPath("$..location").isEmpty()).andExpect(jsonPath("$..shipperId").isEmpty()).andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("Secret"))));
 }
 @Test void publicTimelineNeverConsultsAdminGps() throws Exception {when(shipping.getPublicTracking("PUBLIC")).thenReturn(new ShipmentTracking("PUBLIC","IN_TRANSIT",Instant.parse("2026-12-01T00:00:00Z"),List.of(),null));mvc.perform(get("/api/v1/public/tracking/PUBLIC")).andExpect(status().isOk()).andExpect(jsonPath("$..latitude").isEmpty()).andExpect(jsonPath("$..longitude").isEmpty());verifyNoInteractions(context.getBean(com.dcpost.customer.integration.gps.AdminGpsClient.class));}
 @Test void rejectsInvalidCodeBeforeUpstream() throws Exception {
  mvc.perform(get("/api/v1/public/tracking/invalid!")).andExpect(status().isBadRequest()); verifyNoInteractions(shipping);
 }
 @Test void returnsSafeProblems() throws Exception {
  when(shipping.getPublicTracking("DC123")).thenThrow(new com.dcpost.customer.integration.common.IntegrationException(com.dcpost.customer.integration.common.IntegrationException.Kind.NOT_FOUND,false));
  mvc.perform(get("/api/v1/public/tracking/DC123")).andExpect(status().isNotFound()).andExpect(jsonPath("$.code").value("TRACKING_NOT_FOUND"));
  doThrow(new com.dcpost.customer.integration.common.IntegrationException(com.dcpost.customer.integration.common.IntegrationException.Kind.UNAUTHORIZED,false)).when(shipping).getPublicTracking("DC123");
  mvc.perform(get("/api/v1/public/tracking/DC123")).andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.code").value("SHIPPING_UNAVAILABLE"));
 }

 @Test void trackingRateLimitUsesRemoteAddressAndStopsUpstreamCalls() throws Exception {
  var limiter=new com.dcpost.customer.security.RequestRateLimiter(java.time.Clock.systemUTC(),10,2,java.time.Duration.ofMinutes(1));
  var guard=new com.dcpost.customer.security.AuthRequestGuardFilter(java.util.Set.of(),limiter,new com.dcpost.customer.security.SecurityProblemWriter(new com.fasterxml.jackson.databind.ObjectMapper()));
  var guarded=org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup(context).addFilters(guard).build();
  when(shipping.getPublicTracking("DC123")).thenReturn(new ShipmentTracking("DC123","CREATED",Instant.parse("2026-12-01T00:00:00Z"),List.of(),null));
  guarded.perform(get("/api/v1/public/tracking/DC123")).andExpect(status().isOk());
  guarded.perform(get("/api/v1/public/tracking/DC123")).andExpect(status().isOk());
  guarded.perform(get("/api/v1/public/tracking/DC123")).andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
  verify(shipping,times(2)).getPublicTracking("DC123");
 }
}
