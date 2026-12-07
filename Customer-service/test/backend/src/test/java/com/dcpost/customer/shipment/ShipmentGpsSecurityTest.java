package com.dcpost.customer.shipment;

import com.dcpost.customer.auth.service.AuthService;
import com.dcpost.customer.security.*;
import com.dcpost.customer.shipment.controller.ShipmentGpsController;
import com.dcpost.customer.shipment.dto.ShipmentGpsResponse;
import com.dcpost.customer.shipment.service.ShipmentGpsService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Clock;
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

class ShipmentGpsSecurityTest {
 AnnotationConfigWebApplicationContext context; MockMvc mvc; ShipmentGpsService service; AuthService auth;
 @Configuration @EnableWebMvc @EnableWebSecurity
 @Import({SecurityConfiguration.class,SecurityProblemWriter.class,ShipmentGpsController.class})
 static class Config {
  @Bean ObjectMapper mapper(){return new ObjectMapper().findAndRegisterModules();}
  @Bean Clock clock(){return Clock.systemUTC();}
  @Bean AuthService auth(){return mock(AuthService.class);}
  @Bean ShipmentGpsService service(){return mock(ShipmentGpsService.class);}
 }
 @BeforeEach void setup(){context=new AnnotationConfigWebApplicationContext();context.setServletContext(new MockServletContext());TestPropertySourceUtils.addInlinedPropertiesToEnvironment(context,"customer.cors-allowed-origins=http://localhost:5173","customer.auth.cookie-secure=false");context.register(Config.class);context.refresh();service=context.getBean(ShipmentGpsService.class);auth=context.getBean(AuthService.class);mvc=MockMvcBuilders.webAppContextSetup(context).addFilters(context.getBean("springSecurityFilterChain",jakarta.servlet.Filter.class)).build();}
 @AfterEach void close(){context.close();}
 @Test void anonymousCannotAccessGpsAndServiceNeverRuns() throws Exception {mvc.perform(get("/api/v1/customer/shipments/7/gps")).andExpect(status().isUnauthorized());verifyNoInteractions(service);}
 @Test void authenticatedResponseIsNoStoreAndContainsOnlyGpsAllowlist() throws Exception {var principal=new CustomerPrincipal(17,0);when(auth.authenticate("customer-test-token")).thenReturn(principal);when(service.get(principal,7)).thenReturn(new ShipmentGpsResponse("NO_LOCATION","IN_TRANSIT",null));mvc.perform(get("/api/v1/customer/shipments/7/gps").header("Authorization","Bearer customer-test-token")).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store")).andExpect(jsonPath("$.availability").value("NO_LOCATION")).andExpect(jsonPath("$.customerId").doesNotExist()).andExpect(jsonPath("$.external_customer_id").doesNotExist()).andExpect(jsonPath("$.shipperId").doesNotExist());verify(service).get(principal,7);}
 @Test void publicGpsRouteDoesNotExist() throws Exception {mvc.perform(get("/api/v1/public/shipments/7/gps")).andExpect(status().isNotFound());verifyNoInteractions(service);}
}
