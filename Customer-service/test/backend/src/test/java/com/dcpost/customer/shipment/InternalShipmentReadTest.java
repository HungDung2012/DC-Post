package com.dcpost.customer.shipment;

import com.dcpost.customer.auth.service.AuthService;
import com.dcpost.customer.security.*;
import com.dcpost.customer.shipment.controller.InternalShipmentController;
import com.dcpost.customer.shipment.repository.ShipmentRepository;
import com.dcpost.customer.shipment.service.ShipmentCreationService;
import java.time.Clock;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.context.annotation.*;
import org.springframework.mock.web.MockServletContext;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.test.context.support.TestPropertySourceUtils;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class InternalShipmentReadTest {
 AnnotationConfigWebApplicationContext context; MockMvc mvc;
 @Configuration @EnableWebMvc @EnableWebSecurity
 @Import({SecurityConfiguration.class,SecurityProblemWriter.class,InternalShipmentController.class,com.dcpost.customer.shipment.controller.InternalShipmentReadController.class,com.dcpost.customer.common.exception.ApiExceptionHandler.class})
 @ComponentScan(basePackages="com.dcpost.customer.shipment.service",useDefaultFilters=false,includeFilters=@ComponentScan.Filter(type=FilterType.REGEX,pattern=".*InternalShipmentReadService"))
 static class Config {
  @Bean com.fasterxml.jackson.databind.ObjectMapper mapper(){return new com.fasterxml.jackson.databind.ObjectMapper().findAndRegisterModules();}
  @Bean Clock clock(){return Clock.systemUTC();}
  @Bean AuthService auth(){return mock(AuthService.class);}
  @Bean ShipmentCreationService creation(){return mock(ShipmentCreationService.class);}
  @Bean ShipmentRepository repository(){return mock(ShipmentRepository.class);}
 }
 @BeforeEach void setup(){context=new AnnotationConfigWebApplicationContext();context.setServletContext(new MockServletContext());TestPropertySourceUtils.addInlinedPropertiesToEnvironment(context,"customer.cors-allowed-origins=http://localhost:5173","customer.auth.cookie-secure=false","customer.internal.services.reader.api-key=reader-key","customer.internal.services.reader.permissions=SHIPMENT_READ","customer.internal.services.counter.api-key=counter-key","customer.internal.services.counter.permissions=COUNTER_SHIPMENT_CREATE");context.register(Config.class);context.refresh();mvc=MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean("springSecurityFilterChain",jakarta.servlet.Filter.class)).build();}
 @AfterEach void close(){context.close();}
 private com.dcpost.customer.shipment.entity.Shipment parcel(Long customerId, String code) {
  var contact = new com.dcpost.customer.shipment.entity.Shipment.Contact("Sender", "0900000000", "Address");
  return new com.dcpost.customer.shipment.entity.Shipment(customerId, code, contact, contact,
   new com.dcpost.customer.shipment.entity.Shipment.Parcel(java.math.BigDecimal.ONE,java.math.BigDecimal.TEN,java.math.BigDecimal.TEN,java.math.BigDecimal.TEN),
   new java.math.BigDecimal("25000"), com.dcpost.customer.shipment.model.PickupMethod.HOME_PICKUP,
   com.dcpost.customer.shipment.model.CreationChannel.ONLINE,com.dcpost.customer.shipment.model.PaymentMethod.CASH,
   null,new com.dcpost.customer.shipment.entity.Shipment.Creation("scope","key","hash","customer",1),"Note",java.time.Instant.parse("2026-12-07T00:00:00Z"));
 }
 /** Nested snapshots preserve contacts, fees, and null counter customer ownership. */
 @Test void Test_snapshot_001() throws Exception {
  var repository=context.getBean(ShipmentRepository.class);
  when(repository.findByTrackingCode("P1")).thenReturn(Optional.of(parcel(null,"P1")));
  mvc.perform(get("/api/v1/internal/shipments/by-tracking/P1").header("X-API-Key","reader-key"))
   .andExpect(status().isOk()).andExpect(jsonPath("$.customerId").isEmpty()).andExpect(jsonPath("$.shipment.trackingCode").value("P1"))
   .andExpect(jsonPath("$.shipment.sender.phone").value("0900000000")).andExpect(jsonPath("$.shipment.shippingFee").value(25000));
  when(repository.findByTrackingCode("missing")).thenReturn(Optional.empty());
  mvc.perform(get("/api/v1/internal/shipments/by-tracking/missing").header("X-API-Key","reader-key")).andExpect(status().isNotFound());
  when(repository.findByTrackingCodeIn(List.of("P1","missing"))).thenReturn(List.of(parcel(9L,"P1")));
  mvc.perform(post("/api/v1/internal/shipments/batch").header("X-API-Key","reader-key").contentType("application/json").content("{\"trackingCodes\":[\"P1\",\"missing\"]}"))
   .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1)).andExpect(jsonPath("$.items[0].customerId").value(9)).andExpect(jsonPath("$.items[0].shipment.trackingCode").value("P1"));
 }
 /** Read authority must reach the paginated owner endpoint. */
 @Test void Test_list_001() throws Exception {
  when(context.getBean(ShipmentRepository.class).findAll(any(org.springframework.data.jpa.domain.Specification.class),any(org.springframework.data.domain.Pageable.class))).thenReturn(org.springframework.data.domain.Page.empty(org.springframework.data.domain.PageRequest.of(0,20)));
  mvc.perform(get("/api/v1/internal/shipments").header("X-API-Key","reader-key")).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty()).andExpect(jsonPath("$.size").value(20)).andExpect(jsonPath("$.page").value(0));
 }
 /** Missing and unrelated service credentials cannot read canonical parcels. */
 @Test void Test_security_001() throws Exception {
  for(String path:List.of("/api/v1/internal/shipments","/api/v1/internal/shipments/by-tracking/P1")){
   mvc.perform(get(path)).andExpect(status().isUnauthorized());
   mvc.perform(get(path).header("X-API-Key","counter-key")).andExpect(status().isForbidden());
  }
 }
 /** Pagination bounds and invalid batch inputs fail before querying storage. */
 @Test void Test_validation_001() throws Exception {
  for(String query:List.of("?size=0","?size=101","?page=-1")) mvc.perform(get("/api/v1/internal/shipments"+query).header("X-API-Key","reader-key")).andExpect(status().isBadRequest());
  for(String body:List.of("{}","{\"trackingCodes\":[]}","{\"trackingCodes\":[\" \" ]}","{\"trackingCodes\":[\"P1\",\"P1\"]}","{\"trackingCodes\":[null]}")) mvc.perform(post("/api/v1/internal/shipments/batch").header("X-API-Key","reader-key").contentType("application/json").content(body)).andExpect(status().isBadRequest());
  var mapper=context.getBean(com.fasterxml.jackson.databind.ObjectMapper.class);
  for(var codes:List.of(List.of("x".repeat(256)), java.util.stream.IntStream.range(0,101).mapToObj(i -> "P"+i).toList()))
   mvc.perform(post("/api/v1/internal/shipments/batch").header("X-API-Key","reader-key").contentType("application/json").content(mapper.writeValueAsString(Map.of("trackingCodes",codes)))).andExpect(status().isBadRequest());
  mvc.perform(post("/api/v1/internal/shipments/batch").header("X-API-Key","counter-key").contentType("application/json").content("{\"trackingCodes\":[\"P1\"]}")).andExpect(status().isForbidden());
  verifyNoInteractions(context.getBean(ShipmentRepository.class));
 }
}
