package com.dcpost.customer.payment;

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
class PaymentOwnershipIT {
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
        for(long id:shipmentIds) { jdbc.update("DELETE FROM payments WHERE shipment_id=?",id); jdbc.update("DELETE FROM shipments WHERE shipment_id=?",id); }
        for(long id:userIds) users.deleteById(id);
    }
    /** List and SQL count include only the authenticated owner's attempts, even with a forged userId. */
    @Test void Test_owner_001() throws Exception {
        mvc.perform(request(PATH).param("userId",Long.toString(userIds.get(1))))
                .andExpect(status().isOk()).andExpect(jsonPath("totalElements").value(3)).andExpect(jsonPath("items.length()").value(3))
                .andExpect(jsonPath("items[0].shipmentId").value(ownShipment));
    }
    /** Detail hides foreign, guest and absent payments behind the same not-found code. */
    @Test void Test_owner_002() throws Exception {
        for(long id:List.of(foreign,guest,Long.MAX_VALUE)) mvc.perform(request(PATH+"/"+id))
                .andExpect(status().isNotFound()).andExpect(jsonPath("code").value("PAYMENT_NOT_FOUND"));
    }
    /** Neither list nor detail permits anonymous access. */
    @Test void Test_security_001() throws Exception {
        mvc.perform(get(PATH)).andExpect(status().isUnauthorized());
        mvc.perform(get(PATH+"/"+foreign)).andExpect(status().isUnauthorized());
    }
    /** Equal timestamps use descending payment ID as a stable tiebreaker before pagination. */
    @Test void Test_page_001() throws Exception {
        var expected=jdbc.queryForList("SELECT payment_id FROM payments WHERE shipment_id=? ORDER BY payment_id DESC",Long.class,ownShipment);
        for(int page=0;page<3;page++) mvc.perform(request(PATH).param("page",Integer.toString(page)).param("size","1"))
                .andExpect(status().isOk()).andExpect(jsonPath("totalElements").value(3)).andExpect(jsonPath("totalPages").value(3))
                .andExpect(jsonPath("items[0].paymentId").value(expected.get(page)));
    }
    /** Filters apply within ownership, including foreign shipment filters and empty pages. */
    @Test void Test_filter_001() throws Exception {
        mvc.perform(request(PATH).param("paymentStatus","PAID").param("paymentMethod","CASH").param("shipmentId",Long.toString(ownShipment)))
                .andExpect(status().isOk()).andExpect(jsonPath("totalElements").value(1)).andExpect(jsonPath("items[0].paymentStatus").value("PAID"));
        mvc.perform(request(PATH).param("shipmentId",Long.toString(payments.findById(foreign).orElseThrow().getShipmentId())))
                .andExpect(status().isOk()).andExpect(jsonPath("totalElements").value(0));
        mvc.perform(request(PATH).param("page","5")).andExpect(status().isOk()).andExpect(jsonPath("items.length()").value(0));
    }
    /** Invalid bounds, unsupported sorting and enum values fail as client errors. */
    @Test void Test_validation_001() throws Exception {
        for(var pair:List.of(new String[]{"page","-1"},new String[]{"page","1000001"},new String[]{"size","0"},
                new String[]{"size","101"},new String[]{"sort","amount"},new String[]{"shipmentId","0"},
                new String[]{"paymentStatus","INVALID"},new String[]{"paymentMethod","INVALID"}))
            mvc.perform(request(PATH).param(pair[0],pair[1])).andExpect(status().isBadRequest());
    }
    /** Customer projection exposes result data without PII, provider metadata or scheduler state; GET never mutates payment. */
    @Test void Test_projection_001() throws Exception {
        long id=jdbc.queryForObject("SELECT MAX(payment_id) FROM payments WHERE shipment_id=?",Long.class,ownShipment);
        var before=jdbc.queryForMap("SELECT * FROM payments WHERE payment_id=?",id);
        var response=mvc.perform(request(PATH+"/"+id)).andExpect(status().isOk()).andExpect(jsonPath("paymentStatus").value("PAID"))
                .andExpect(jsonPath("trackingCode").isString()).andExpect(jsonPath("paidAt").isString()).andReturn().getResponse();
        var body=json.readTree(response.getContentAsByteArray());
        Set<String> names=new HashSet<>(); body.fieldNames().forEachRemaining(names::add);
        assertThat(names).containsExactlyInAnyOrder("paymentId","shipmentId","trackingCode","amount","paymentMethod","paymentStatus",
                "transactionRef","createdAt","updatedAt","paidAt","expiresAt");
        assertThat(jdbc.queryForMap("SELECT * FROM payments WHERE payment_id=?",id)).isEqualTo(before);
    }
}
