package com.dcpost.customer.dashboard;

import com.dcpost.customer.auth.dto.RegisterRequest;
import com.dcpost.customer.auth.service.*;
import com.dcpost.customer.payment.entity.Payment;
import com.dcpost.customer.payment.model.PaymentStatus;
import com.dcpost.customer.payment.repository.PaymentRepository;
import com.dcpost.customer.shipment.entity.Shipment;
import com.dcpost.customer.shipment.model.*;
import com.dcpost.customer.shipment.repository.ShipmentRepository;
import com.dcpost.customer.user.repository.UserRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@ActiveProfiles("test")
@AutoConfigureMockMvc(print=org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint.NONE)
class CustomerPrerequisitesIT {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired RegistrationService registration;
    @Autowired AuthService auth;
    @Autowired UserRepository users;
    @Autowired ShipmentRepository shipments;
    @Autowired PaymentRepository payments;
    @Autowired JdbcTemplate jdbc;
    List<Long> shipmentIds=new ArrayList<>();
    List<Long> userIds=new ArrayList<>();
    String token;
    long owner,foreign,guest,ownShipment;
    static final String PATH="/api/v1/customer/payments";
    @BeforeEach void setup() {
        String email=UUID.randomUUID()+"@example.invalid";
        owner=register(email); long other=register(UUID.randomUUID()+"@example.invalid");
        token=auth.login(email,"safe-password").accessToken();
        ownShipment=shipment(owner);
        foreign=payment(shipment(other),PaymentStatus.PAID);
        guest=payment(shipment(null),PaymentStatus.PAID);
        payment(ownShipment,PaymentStatus.FAILED);
        payment(ownShipment,PaymentStatus.UNKNOWN);
        payment(ownShipment,PaymentStatus.PAID);
    }
    long register(String email) {
        long id=registration.register(new RegisterRequest("History fixture",email,
                "09"+String.format("%08d",java.util.concurrent.ThreadLocalRandom.current().nextInt(100000000)),"safe-password")).id();
        userIds.add(id); return id;
    }
    long shipment(Long customer) {
        var contact=new Shipment.Contact("Private fixture","0900000000","Private address");
        long id=shipments.saveAndFlush(new Shipment(customer,"DC"+UUID.randomUUID().toString().replace("-",""),contact,contact,
                new Shipment.Parcel(BigDecimal.ONE,BigDecimal.TEN,BigDecimal.TEN,BigDecimal.TEN),new BigDecimal("25000"),
                PickupMethod.DROP_OFF,CreationChannel.COUNTER,PaymentMethod.CASH,1,
                new Shipment.Creation("test:history",UUID.randomUUID().toString(),"0".repeat(64),"fixture",1),null,Instant.now())).getId();
        shipmentIds.add(id); return id;
    }
    long payment(long shipment,PaymentStatus status) {
        var now=Instant.parse("2026-11-01T00:00:00Z");
        var p=new Payment(shipment,new BigDecimal("25000"),PaymentMethod.CASH,"CASH:fixture:"+UUID.randomUUID(),null,null,null,now);
        p.recordVerifiedResult(status,null,null,null,status==PaymentStatus.PAID?now:null,now);
        return payments.saveAndFlush(p).getId();
    }
    org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request(String path) {
        return get(path).header("Authorization","Bearer "+token);
    }
    @AfterEach void cleanup() {
        for(long id:shipmentIds) { jdbc.update("DELETE FROM refunds WHERE payment_id IN (SELECT payment_id FROM payments WHERE shipment_id=?)",id); jdbc.update("DELETE FROM payments WHERE shipment_id=?",id); jdbc.update("DELETE FROM shipments WHERE shipment_id=?",id); }
        for(long id:userIds) users.deleteById(id);
    }

    @Autowired com.dcpost.customer.refund.repository.RefundRepository refunds;
    /** Refund read is owned paginated and does not mutate. */
 @Test void Test_refundReadIsOwnedPaginatedAndDoesNotMutate_001() throws Exception {
      var now=Instant.now();
      long paid=jdbc.queryForObject("SELECT MAX(payment_id) FROM payments WHERE shipment_id=?",Long.class,ownShipment);
      long own=refunds.saveAndFlush(new com.dcpost.customer.refund.entity.Refund(paid,new BigDecimal("25000"),"ownRefund",now)).getId();
      long other=refunds.saveAndFlush(new com.dcpost.customer.refund.entity.Refund(foreign,new BigDecimal("25000"),"otherRefund",now)).getId();
      mvc.perform(request("/api/v1/customer/refunds").param("size","1")).andExpect(status().isOk())
        .andExpect(jsonPath("totalElements").value(1)).andExpect(jsonPath("items[0].refundId").value(own))
        .andExpect(jsonPath("items[0].status").value("PENDING"));
      for(long id:List.of(other,Long.MAX_VALUE))mvc.perform(request("/api/v1/customer/refunds/"+id)).andExpect(status().isNotFound());
      var before=jdbc.queryForMap("SELECT * FROM refunds WHERE refund_id=?",own);
      mvc.perform(request("/api/v1/customer/refunds/"+own)).andExpect(status().isOk())
        .andExpect(jsonPath("refundedAt").isEmpty()).andExpect(jsonPath("requestMetadata").doesNotExist());
      assertThat(jdbc.queryForMap("SELECT * FROM refunds WHERE refund_id=?",own)).isEqualTo(before);
      mvc.perform(request("/api/v1/customer/refunds").param("page","1").param("size","1")).andExpect(jsonPath("items").isEmpty());
    }
    /** Dashboard uses local range and paid time independent of creation. */
 @Test void Test_dashboardUsesLocalRangeAndPaidTimeIndependentOfCreation_001() throws Exception {
      var today=java.time.LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh"));
      var from=today.minusDays(6).atStartOfDay(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
      jdbc.update("UPDATE shipments SET created_at=? WHERE shipment_id=?",java.time.LocalDateTime.ofInstant(from,java.time.ZoneOffset.UTC),ownShipment);
      jdbc.update("UPDATE payments SET paid_at=? WHERE shipment_id=? AND payment_status='PAID'",java.time.LocalDateTime.ofInstant(Instant.now(),java.time.ZoneOffset.UTC),ownShipment);
      mvc.perform(request("/api/v1/customer/dashboard").param("days","7")).andExpect(status().isOk())
       .andExpect(jsonPath("totalShipments").value(1)).andExpect(jsonPath("paidShippingFee").value(25000))
       .andExpect(jsonPath("createdSeries.length()").value(7)).andExpect(jsonPath("createdSeries[0].count").value(1))
       .andExpect(jsonPath("shippingMetricsAvailability").value("UNAVAILABLE"));
      jdbc.update("UPDATE shipments SET created_at=? WHERE shipment_id=?",java.time.LocalDateTime.ofInstant(from.minusSeconds(1),java.time.ZoneOffset.UTC),ownShipment);
      mvc.perform(request("/api/v1/customer/dashboard").param("days","7")).andExpect(jsonPath("totalShipments").value(0))
        .andExpect(jsonPath("paidShippingFee").value(25000));
    }
    /** New customer endpoints require authentication. */
 @Test void Test_newCustomerEndpointsRequireAuthentication_001() throws Exception {
      for(String path:List.of("/api/v1/customer/dashboard","/api/v1/customer/refunds","/api/v1/customer/refunds/1"))mvc.perform(get(path)).andExpect(status().isUnauthorized());
      mvc.perform(post("/api/v1/customer/quotes").contentType("application/json").content("{}" )).andExpect(status().isUnauthorized());
    }
}
