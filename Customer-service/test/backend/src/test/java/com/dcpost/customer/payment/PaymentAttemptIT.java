package com.dcpost.customer.payment;

import com.dcpost.customer.auth.dto.RegisterRequest;
import com.dcpost.customer.auth.dto.AuthSession;
import com.dcpost.customer.auth.service.*;
import com.dcpost.customer.payment.service.PaymentService;
import com.dcpost.customer.shipment.entity.Shipment;
import com.dcpost.customer.shipment.model.*;
import com.dcpost.customer.shipment.repository.ShipmentRepository;
import com.dcpost.customer.user.repository.UserRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"customer.vnpay.tmn-code=TEST0001", "customer.vnpay.hash-secret=task20-public-fixture-key-not-a-merchant-secret"})
@ActiveProfiles("test")
@AutoConfigureMockMvc(print = org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint.NONE)
class PaymentAttemptIT {
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired RegistrationService registration;
    @Autowired AuthService auth;
    @Autowired UserRepository users;
    @Autowired ShipmentRepository shipments;
    @Autowired PaymentService service;
    @Autowired JdbcTemplate jdbc;
    private AuthSession owner;
    private AuthSession other;
    private final List<Long> ids = new ArrayList<>();
    private long online;
    private long cash;
    private long foreign;
    private long guest;

    private AuthSession customer() {
        String email = UUID.randomUUID() + "@example.invalid";
        String phone = "09" + String.format("%08d", ThreadLocalRandom.current().nextInt(100_000_000));
        registration.register(new RegisterRequest("Payment fixture", email, phone, "safe-password"));
        return auth.login(email, "safe-password");
    }
    private long seed(Long customerId, PaymentMethod method) {
        var contact = new Shipment.Contact("Fixture", "0900000000", "Fixture address");
        var shipment = new Shipment(customerId, "DC" + UUID.randomUUID().toString().replace("-", ""), contact, contact,
                new Shipment.Parcel(BigDecimal.ONE, BigDecimal.TEN, BigDecimal.TEN, BigDecimal.TEN), new BigDecimal("25000"),
                PickupMethod.DROP_OFF, customerId == null ? CreationChannel.COUNTER : CreationChannel.ONLINE, method, 1,
                new Shipment.Creation("test:payment", UUID.randomUUID().toString(), "0".repeat(64), "fixture", 1), null, Instant.now());
        long id = shipments.saveAndFlush(shipment).getId(); ids.add(id); return id;
    }
    @BeforeEach void setup() {
        owner = customer(); other = customer();
        online = seed(owner.account().id(), PaymentMethod.VNPAY); cash = seed(owner.account().id(), PaymentMethod.CASH);
        foreign = seed(other.account().id(), PaymentMethod.VNPAY); guest = seed(null, PaymentMethod.VNPAY);
    }
    @AfterEach void cleanup() {
        for (long id : ids) {
            jdbc.update("DELETE FROM payments WHERE shipment_id=?", id);
            jdbc.update("DELETE FROM shipments WHERE shipment_id=?", id);
        }
        users.deleteById(owner.account().id()); users.deleteById(other.account().id());
    }
    private String path(long id) { return "/api/v1/customer/shipments/" + id + "/payments/vnpay"; }
    private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request(long id) {
        return post(path(id)).header("Authorization", "Bearer " + owner.accessToken());
    }
    private int count() { return jdbc.queryForObject("SELECT COUNT(*) FROM payments WHERE shipment_id=?", Integer.class, online); }
    private Map<String, String> parameters(String url) {
        var fields = new LinkedHashMap<String, String>();
        for (String pair : URI.create(url).getRawQuery().split("&")) {
            String[] parts = pair.split("=", 2);
            fields.put(URLDecoder.decode(parts[0], StandardCharsets.UTF_8), URLDecoder.decode(parts[1], StandardCharsets.UTF_8));
        }
        return fields;
    }

    /** Real security/controller/service/JPA ignore forged money and targets; connection IP beats spoofed forwarding headers. */
    @Test void Test_createVnPayPayment_001() throws Exception {
        var response = mvc.perform(request(online).contentType(MediaType.APPLICATION_JSON)
                .content("{\"amount\":1,\"customerId\":0,\"returnUrl\":\"https://attacker.invalid\",\"merchant\":\"ATTACKER\"}")
                .header("X-Forwarded-For", "1.2.3.4").with(req -> { req.setRemoteAddr("203.0.113.9"); return req; }))
                .andExpect(status().isOk()).andExpect(jsonPath("paymentId").isNumber())
                .andExpect(jsonPath("expiresAt").isNotEmpty()).andReturn().getResponse();
        var body = json.readTree(response.getContentAsByteArray()); assertThat(body.size()).isEqualTo(3);
        var fields = parameters(body.path("paymentUrl").asText());
        assertThat(fields).containsEntry("vnp_Amount", "2500000").containsEntry("vnp_CurrCode", "VND")
                .containsEntry("vnp_TmnCode", "TEST0001").containsEntry("vnp_IpAddr", "203.0.113.9")
                .containsEntry("vnp_ReturnUrl", "http://localhost:18080/api/v1/payments/vnpay/return");
        assertThat(response.getContentAsString()).doesNotContain("task20-public-fixture-key", "attacker.invalid", "hashSecret");
        assertThat(count()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT payment_status FROM payments WHERE shipment_id=?", String.class, online)).isEqualTo("PENDING");
        assertThat(jdbc.queryForObject("SELECT sync_status FROM shipments WHERE shipment_id=?", String.class, online)).isEqualTo("WAITING_PAYMENT");
        assertThat(jdbc.queryForObject("SELECT provider_created_date FROM payments WHERE shipment_id=?", String.class, online)).isEqualTo(fields.get("vnp_CreateDate"));
    }

    /** A repeated POST reuses the signed attempt and expiry, rather than opening another charge. */
    @Test void Test_createVnPayPayment_002() throws Exception {
        var first = mvc.perform(request(online)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        var second = mvc.perform(request(online)).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(json.readTree(second)).isEqualTo(json.readTree(first)); assertThat(count()).isEqualTo(1);
    }

    /** Two actual service transactions racing on the same shipment return one persisted reference and payment ID. */
    @Test void Test_createVnPayPayment_003() throws Exception {
        var start = new CyclicBarrier(2); var executor = Executors.newFixedThreadPool(2);
        try {
            var first = executor.submit(() -> { start.await(10, TimeUnit.SECONDS); return service.createVnPayPayment(owner.account().id(), online, "127.0.0.1"); });
            var second = executor.submit(() -> { start.await(10, TimeUnit.SECONDS); return service.createVnPayPayment(owner.account().id(), online, "127.0.0.1"); });
            assertThat(first.get(20, TimeUnit.SECONDS)).isEqualTo(second.get(20, TimeUnit.SECONDS)); assertThat(count()).isEqualTo(1);
        } finally { executor.shutdownNow(); }
    }

    /** Anonymous callers are rejected, and foreign/guest/missing IDs share a safe 404 before payment checks. */
    @Test void Test_security_001() throws Exception {
        mvc.perform(post(path(online))).andExpect(status().isUnauthorized());
        for (long id : List.of(foreign, guest, Long.MAX_VALUE))
            mvc.perform(request(id)).andExpect(status().isNotFound()).andExpect(jsonPath("code").value("SHIPMENT_NOT_FOUND"));
        mvc.perform(request(cash)).andExpect(status().isConflict()).andExpect(jsonPath("code").value("PAYMENT_NOT_ALLOWED"));
        assertThat(count()).isZero();
    }

    /** In-progress or confirmed cancellation prevents online payment without mutating cancellation/sync state. */
    @Test void Test_cancellation_001() throws Exception {
        for (String status : List.of("REQUESTED", "UNKNOWN", "CONFIRMED")) {
            jdbc.update("UPDATE shipments SET cancellation_status=? WHERE shipment_id=?", status, online);
            mvc.perform(request(online)).andExpect(status().isConflict()).andExpect(jsonPath("code").value("PAYMENT_NOT_ALLOWED"));
        }
        assertThat(count()).isZero();
    }

    /** PAID and UNKNOWN retain their financial truth and block all new attempts. */
    @Test void Test_blockingAttempts_001() throws Exception {
        service.createVnPayPayment(owner.account().id(), online, "127.0.0.1");
        for (var pair : Map.of("PAID", "PAYMENT_ALREADY_PAID", "UNKNOWN", "PAYMENT_RECONCILIATION_REQUIRED").entrySet()) {
            jdbc.update("UPDATE payments SET payment_status=? WHERE shipment_id=?", pair.getKey(), online);
            mvc.perform(request(online)).andExpect(status().isConflict()).andExpect(jsonPath("code").value(pair.getValue()));
            assertThat(jdbc.queryForObject("SELECT payment_status FROM payments WHERE shipment_id=?", String.class, online)).isEqualTo(pair.getKey());
        }
        assertThat(count()).isEqualTo(1);
    }

    /** Local expiry alone does not mark a pending payment failed or allow another charge. */
    @Test void Test_blockingAttempts_002() throws Exception {
        service.createVnPayPayment(owner.account().id(), online, "127.0.0.1");
        jdbc.update("UPDATE payments SET expires_at='2020-01-01 00:00:00' WHERE shipment_id=?", online);
        mvc.perform(request(online)).andExpect(status().isConflict()).andExpect(jsonPath("code").value("PAYMENT_RECONCILIATION_REQUIRED"));
        assertThat(count()).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT payment_status FROM payments WHERE shipment_id=?", String.class, online)).isEqualTo("PENDING");
    }

    /** Only history already concluded FAILED/EXPIRED allows a new unique attempt; old records remain. */
    @Test void Test_retry_001() throws Exception {
        var first = service.createVnPayPayment(owner.account().id(), online, "127.0.0.1");
        jdbc.update("UPDATE payments SET payment_status='FAILED' WHERE payment_id=?", first.paymentId());
        var second = service.createVnPayPayment(owner.account().id(), online, "127.0.0.1");
        jdbc.update("UPDATE payments SET payment_status='EXPIRED' WHERE payment_id=?", second.paymentId());
        var third = service.createVnPayPayment(owner.account().id(), online, "127.0.0.1");
        assertThat(Set.of(first.paymentId(), second.paymentId(), third.paymentId())).hasSize(3); assertThat(count()).isEqualTo(3);
    }

    /** Unsupported provider amounts fail before inserting a new attempt and do not alter the shipment fee. */
    @Test void Test_providerFailure_001() throws Exception {
        jdbc.update("UPDATE shipments SET shipping_fee=10000000000 WHERE shipment_id=?", online);
        mvc.perform(request(online)).andExpect(status().isConflict()).andExpect(jsonPath("code").value("VNPAY_AMOUNT_UNSUPPORTED"));
        assertThat(count()).isZero();
    }

    /** Merchant changes cannot re-sign old attempts under a different merchant or expose configuration. */
    @Test void Test_providerFailure_002() throws Exception {
        service.createVnPayPayment(owner.account().id(), online, "127.0.0.1");
        jdbc.update("UPDATE payments SET merchant_code='OLDM0001' WHERE shipment_id=?", online);
        mvc.perform(request(online)).andExpect(status().isServiceUnavailable()).andExpect(jsonPath("code").value("VNPAY_UNAVAILABLE"))
                .andExpect(jsonPath("correlationId").isNotEmpty());
        assertThat(count()).isEqualTo(1);
    }
}
