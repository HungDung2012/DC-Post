package com.dcpost.customer.payment;

import com.dcpost.customer.auth.dto.RegisterRequest;
import com.dcpost.customer.auth.service.*;
import com.dcpost.customer.shipment.entity.Shipment;
import com.dcpost.customer.shipment.model.*;
import com.dcpost.customer.shipment.repository.ShipmentRepository;
import com.dcpost.customer.user.repository.UserRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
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

@SpringBootTest(properties={"customer.internal.services.cashier-a.api-key=cash-fixture-a",
        "customer.internal.services.cashier-a.permissions[0]=CASH_PAYMENT_CONFIRM",
        "customer.internal.services.cashier-b.api-key=cash-fixture-b",
        "customer.internal.services.cashier-b.permissions[0]=CASH_PAYMENT_CONFIRM",
        "customer.internal.services.counter.api-key=cash-fixture-counter"})
@ActiveProfiles("test")
@AutoConfigureMockMvc(print=org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint.NONE)
class CashPaymentIT {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired ShipmentRepository shipments;
    @Autowired UserRepository users;
    @Autowired RegistrationService registration;
    @Autowired AuthService auth;
    @Autowired JdbcTemplate jdbc;
    List<Long> ids=new ArrayList<>();
    long cash;
    long vnpay;
    Long userId;
    String receipt;
    @BeforeEach void setup() {
        cash=seed(PaymentMethod.CASH); vnpay=seed(PaymentMethod.VNPAY); receipt="R-"+UUID.randomUUID();
    }
    @AfterEach void cleanup() {
        for(long id:ids) { jdbc.update("DELETE FROM payments WHERE shipment_id=?",id); jdbc.update("DELETE FROM shipments WHERE shipment_id=?",id); }
        if(userId!=null) users.deleteById(userId);
    }
    long seed(PaymentMethod method) {
        var contact=new Shipment.Contact("Cash fixture","0900000000","Fixture address");
        long id=shipments.saveAndFlush(new Shipment(null,"DC"+UUID.randomUUID().toString().replace("-",""),contact,contact,
                new Shipment.Parcel(BigDecimal.ONE,BigDecimal.TEN,BigDecimal.TEN,BigDecimal.TEN),new BigDecimal("25000"),
                PickupMethod.DROP_OFF,CreationChannel.COUNTER,method,1,
                new Shipment.Creation("test:cash",UUID.randomUUID().toString(),"0".repeat(64),"fixture",1),null,Instant.now())).getId();
        ids.add(id); return id;
    }
    String path(long id) { return "/api/v1/internal/shipments/"+id+"/cash-confirmations"; }
    org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request(long id,String key,String ref,String amount) {
        return post(path(id)).header("X-API-Key",key).contentType("application/json")
                .content("{\"receiptReference\":\""+ref+"\",\"amount\":"+amount+"}");
    }
    int count(long id) { return jdbc.queryForObject("SELECT COUNT(*) FROM payments WHERE shipment_id=?",Integer.class,id); }

    /** An authorized collecting service records one PAID from the verified shipment fee, with no VNPay metadata. */
    @Test void Test_confirm_001() throws Exception {
        var before=Instant.now().minusSeconds(1);
        var response=mvc.perform(request(cash,"cash-fixture-a",receipt,"25000"))
                .andExpect(status().isOk()).andExpect(jsonPath("paymentId").isNumber()).andExpect(jsonPath("paymentStatus").value("PAID"))
                .andExpect(jsonPath("receiptReference").value(receipt)).andExpect(jsonPath("requiresCoordination").value(false)).andReturn().getResponse();
        long id=json.readTree(response.getContentAsByteArray()).path("paymentId").asLong();
        var row=jdbc.queryForMap("SELECT * FROM payments WHERE payment_id=?",id);
        assertThat(row.get("payment_method")).isEqualTo("CASH"); assertThat(row.get("transaction_ref")).isEqualTo("CASH:cashier-a:"+receipt);
        for(String field:List.of("merchant_code","provider_created_date","expires_at","next_check_at","provider_transaction_id","response_code","provider_transaction_status"))
            assertThat(row.get(field)).as(field).isNull();
        assertThat(Instant.parse(json.readTree(response.getContentAsByteArray()).path("paidAt").asText())).isAfter(before);
        assertThat(shipments.findById(cash).orElseThrow().getSyncStatus()).isEqualTo(SyncStatus.PENDING); assertThat(count(cash)).isEqualTo(1);
    }
    /** Missing/wrong service key, insufficient permissions and Customer JWT cannot confirm collection. */
    @Test void Test_security_001() throws Exception {
        mvc.perform(post(path(cash))).andExpect(status().isUnauthorized());
        mvc.perform(request(cash,"wrong",receipt,"25000")).andExpect(status().isUnauthorized());
        mvc.perform(request(cash,"cash-fixture-counter",receipt,"25000")).andExpect(status().isForbidden());
        String email=UUID.randomUUID()+"@example.invalid";
        userId=registration.register(new RegisterRequest("Cash security",email,"09"+String.format("%08d",ThreadLocalRandom.current().nextInt(100000000)),"safe-password")).id();
        var session=auth.login(email,"safe-password");
        mvc.perform(post(path(cash)).header("Authorization","Bearer "+session.accessToken()).contentType("application/json")
                .content("{\"receiptReference\":\"R-1\",\"amount\":25000}")).andExpect(status().isUnauthorized()); assertThat(count(cash)).isZero();
    }
    /** Receipt replay returns the original identity and timestamp without creating another payment. */
    @Test void Test_replay_001() throws Exception {
        var first=mvc.perform(request(cash,"cash-fixture-a",receipt,"25000")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        var replay=mvc.perform(request(cash,"cash-fixture-a",receipt,"25000.00")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(json.readTree(replay)).isEqualTo(json.readTree(first)); assertThat(count(cash)).isEqualTo(1);
    }
    /** Another receipt or collecting source after PAID cannot produce a second collected payment. */
    @Test void Test_replay_002() throws Exception {
        mvc.perform(request(cash,"cash-fixture-a",receipt,"25000")).andExpect(status().isOk());
        mvc.perform(request(cash,"cash-fixture-a",receipt+"X","25000")).andExpect(status().isConflict()).andExpect(jsonPath("code").value("CASH_ALREADY_CONFIRMED"));
        mvc.perform(request(cash,"cash-fixture-b",receipt,"25000")).andExpect(status().isConflict()); assertThat(count(cash)).isEqualTo(1);
    }
    /** A receipt cannot move to another shipment; distinct collecting services have independent receipt namespaces. */
    @Test void Test_receipt_001() throws Exception {
        long other=seed(PaymentMethod.CASH);
        mvc.perform(request(cash,"cash-fixture-a",receipt,"25000")).andExpect(status().isOk());
        mvc.perform(request(other,"cash-fixture-a",receipt,"25000")).andExpect(status().isConflict()).andExpect(jsonPath("code").value("CASH_RECEIPT_CONFLICT"));
        mvc.perform(request(other,"cash-fixture-b",receipt,"25000")).andExpect(status().isOk()); assertThat(count(other)).isEqualTo(1);
    }
    /** Money must match the backend fee and VNPAY shipments cannot receive CASH confirmation. */
    @Test void Test_validation_001() throws Exception {
        mvc.perform(request(cash,"cash-fixture-a",receipt,"1")).andExpect(status().isConflict()).andExpect(jsonPath("code").value("CASH_AMOUNT_MISMATCH"));
        mvc.perform(request(vnpay,"cash-fixture-a",receipt,"25000")).andExpect(status().isConflict()).andExpect(jsonPath("code").value("CASH_METHOD_MISMATCH"));
        mvc.perform(request(Long.MAX_VALUE,"cash-fixture-a",receipt,"25000")).andExpect(status().isNotFound());
        assertThat(count(cash)).isZero(); assertThat(count(vnpay)).isZero();
    }
    /** Malformed receipt identifiers and non-integral/negative/missing amounts fail validation before persistence. */
    @Test void Test_validation_002() throws Exception {
        for(String ref:List.of("","R with space","R:other","R".repeat(61)))
            mvc.perform(request(cash,"cash-fixture-a",ref,"25000")).andExpect(status().isBadRequest());
        for(String amount:List.of("-1","25000.01","null"))
            mvc.perform(request(cash,"cash-fixture-a",receipt,amount)).andExpect(status().isBadRequest());
        mvc.perform(post(path(cash)).header("X-API-Key","cash-fixture-a").contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("fieldErrors.receiptReference").exists());
        assertThat(count(cash)).isZero();
    }
    /** Real collection reported after cancellation remains PAID for coordination and never invokes VNPay refund. */
    @Test void Test_cancelled_001() throws Exception {
        jdbc.update("UPDATE shipments SET cancellation_status='CONFIRMED',cancelled_at=UTC_TIMESTAMP(),sync_status='CANCELLED' WHERE shipment_id=?",cash);
        mvc.perform(request(cash,"cash-fixture-a",receipt,"25000")).andExpect(status().isOk())
                .andExpect(jsonPath("paymentStatus").value("PAID")).andExpect(jsonPath("requiresCoordination").value(true));
        assertThat(shipments.findById(cash).orElseThrow().getSyncStatus()).isEqualTo(SyncStatus.CANCELLED);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM refunds r JOIN payments p ON r.payment_id=p.payment_id WHERE p.shipment_id=?",Integer.class,cash)).isZero();
    }
    List<Integer> race(long firstId,String firstRef,long secondId,String secondRef) throws Exception {
        var start=new CyclicBarrier(2); var pool=Executors.newFixedThreadPool(2);
        try {
            var a=pool.submit(()->{start.await(10,TimeUnit.SECONDS);return mvc.perform(request(firstId,"cash-fixture-a",firstRef,"25000")).andReturn().getResponse().getStatus();});
            var b=pool.submit(()->{start.await(10,TimeUnit.SECONDS);return mvc.perform(request(secondId,"cash-fixture-a",secondRef,"25000")).andReturn().getResponse().getStatus();});
            return List.of(a.get(20,TimeUnit.SECONDS),b.get(20,TimeUnit.SECONDS));
        } finally {pool.shutdownNow();}
    }
    /** Concurrent repeated receipt requests serialize and return one persisted payment. */
    @Test void Test_concurrency_001() throws Exception {
        assertThat(race(cash,receipt,cash,receipt)).containsExactly(200,200); assertThat(count(cash)).isEqualTo(1);
    }
    /** Concurrent different receipts on one shipment produce one PAID and one safe conflict. */
    @Test void Test_concurrency_002() throws Exception {
        assertThat(race(cash,receipt,cash,receipt+"X")).containsExactlyInAnyOrder(200,409); assertThat(count(cash)).isEqualTo(1);
    }
    /** The unique reference prevents concurrent reuse across different shipment locks and the loser rolls back. */
    @Test void Test_concurrency_003() throws Exception {
        for(int attempt=0;attempt<5;attempt++) {
            long first=seed(PaymentMethod.CASH),other=seed(PaymentMethod.CASH);
            String reference="R-"+UUID.randomUUID();
            assertThat(race(first,reference,other,reference)).containsExactlyInAnyOrder(200,409);
            assertThat(count(first)+count(other)).isEqualTo(1);
        }
    }
}
