package com.dcpost.customer.payment;

import com.dcpost.customer.payment.entity.Payment;
import com.dcpost.customer.payment.repository.PaymentRepository;
import com.dcpost.customer.payment.service.PaymentReconciliationService;
import com.dcpost.customer.payment.service.PaymentReconciliationStateService;
import com.dcpost.customer.payment.service.PaymentNotificationService;
import com.dcpost.customer.integration.vnpay.VnPayQueryClient;
import com.dcpost.customer.shipment.entity.Shipment;
import com.dcpost.customer.shipment.model.*;
import com.dcpost.customer.shipment.repository.ShipmentRepository;
import com.dcpost.customer.shipment.service.*;
import com.dcpost.customer.integration.shipping.ShippingClient;
import com.dcpost.customer.integration.shipping.dto.*;
import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"customer.vnpay.tmn-code=TEST0001", "customer.vnpay.hash-secret=task21-public-fixture-key",
        "customer.vnpay.reconciliation-enabled=false"})
@ActiveProfiles("test")
@AutoConfigureMockMvc(print = org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint.NONE)
class PaymentNotificationIT {
    @Autowired MockMvc mvc;
    @Autowired ShipmentRepository shipments;
    @Autowired PaymentRepository payments;
    @Autowired JdbcTemplate jdbc;
    @Autowired ShipmentSyncStateService syncState;
    @Autowired ShipmentSyncService sync;
    @MockitoBean ShippingClient shipping;
    @MockitoBean VnPayQueryClient providerQuery;
    @Autowired PaymentReconciliationService reconciliation;
    @Autowired PaymentReconciliationStateService reconciliationState;
    @Autowired PaymentNotificationService notifications;
    long shipmentId;
    Payment payment;
    @BeforeEach void setup() {
        var contact = new Shipment.Contact("Callback fixture", "0900000000", "Fixture address");
        var shipment = new Shipment(null, "DC"+UUID.randomUUID().toString().replace("-", ""), contact, contact,
                new Shipment.Parcel(BigDecimal.ONE, BigDecimal.TEN, BigDecimal.TEN, BigDecimal.TEN), new BigDecimal("25000"),
                PickupMethod.DROP_OFF, CreationChannel.COUNTER, PaymentMethod.VNPAY, 1,
                new Shipment.Creation("test:ipn", UUID.randomUUID().toString(), "0".repeat(64), "fixture", 1), null, Instant.now());
        shipmentId = shipments.saveAndFlush(shipment).getId();
        payment = payments.saveAndFlush(new Payment(shipmentId, new BigDecimal("25000"), PaymentMethod.VNPAY,
                UUID.randomUUID().toString().replace("-", ""), "TEST0001", "20261129120000", Instant.now().plusSeconds(900), Instant.now()));
    }
    @AfterEach void cleanup() {
        jdbc.update("DELETE FROM payments WHERE shipment_id=?", shipmentId);
        jdbc.update("DELETE FROM shipments WHERE shipment_id=?", shipmentId);
    }
    Map<String,String> success() {
        return new TreeMap<>(Map.of("vnp_TmnCode", "TEST0001", "vnp_TxnRef", payment.getTransactionRef(),
                "vnp_Amount", "2500000", "vnp_ResponseCode", "00", "vnp_TransactionStatus", "00",
                "vnp_TransactionNo", "0000123456", "vnp_PayDate", "20261129120500"));
    }
    // Independent callback producer; never calls the application's signer.
    String hash(Map<String,String> fields) throws Exception {
        var pairs = new ArrayList<String>();
        for (var e : new TreeMap<>(fields).entrySet())
            pairs.add(URLEncoder.encode(e.getKey(), StandardCharsets.UTF_8)+"="+URLEncoder.encode(e.getValue(), StandardCharsets.UTF_8).replace("*", "%2A"));
        var mac=Mac.getInstance("HmacSHA512"); mac.init(new SecretKeySpec("task21-public-fixture-key".getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
        return HexFormat.of().formatHex(mac.doFinal(String.join("&",pairs).getBytes(StandardCharsets.UTF_8)));
    }
    String ipn(Map<String,String> fields, String signature) throws Exception {
        var request=get("/api/v1/payments/vnpay/ipn").param("vnp_SecureHash", signature);
        fields.forEach(request::param);
        var body=mvc.perform(request).andExpect(status().isOk()).andExpect(content().contentTypeCompatibleWith("application/json"))
                .andReturn().getResponse().getContentAsString();
        return new com.fasterxml.jackson.databind.ObjectMapper().readTree(body).path("RspCode").asText();
    }
    String ipn(Map<String,String> fields) throws Exception { return ipn(fields,hash(fields)); }
    String financial() { return payments.findById(payment.getId()).orElseThrow().getStatus().name(); }
    String state() { return shipments.findById(shipmentId).orElseThrow().getSyncStatus().name(); }

    /** Verified IPN commits PAID and runnable sync together; duplicate does not enqueue again. */
    @Test void Test_ipn_001() throws Exception {
        assertThat(ipn(success())).isEqualTo("00"); assertThat(financial()).isEqualTo("PAID"); assertThat(state()).isEqualTo("PENDING");
        assertThat(payments.findById(payment.getId()).orElseThrow().getPaidAt()).isEqualTo(Instant.parse("2026-11-29T05:05:00Z"));
        assertThat(ipn(success())).isEqualTo("02");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM payments WHERE shipment_id=?",Integer.class,shipmentId)).isEqualTo(1);
    }
    /** Invalid signatures and duplicate protocol parameters cannot mutate persisted money. */
    @Test void Test_ipn_002() throws Exception {
        assertThat(ipn(success(),"0".repeat(128))).isEqualTo("97");
        var fields=success(); var req=get("/api/v1/payments/vnpay/ipn").param("vnp_SecureHash",hash(fields)); fields.forEach(req::param);
        mvc.perform(req.param("vnp_Amount","1")).andExpect(status().isOk()).andExpect(jsonPath("RspCode").value("97"));
        assertThat(financial()).isEqualTo("PENDING"); assertThat(state()).isEqualTo("WAITING_PAYMENT");
    }
    /** Signed unknown reference, wrong merchant and wrong amount use provider acknowledgements without changing state. */
    @Test void Test_ipn_003() throws Exception {
        var fields=success(); fields.put("vnp_TxnRef","missing"); assertThat(ipn(fields)).isEqualTo("01");
        fields=success(); fields.put("vnp_TmnCode","WRONG001"); assertThat(ipn(fields)).isEqualTo("99");
        fields=success(); fields.put("vnp_Amount","1"); assertThat(ipn(fields)).isEqualTo("04");
        assertThat(financial()).isEqualTo("PENDING");
    }
    /** Late real success overrides earlier verified failure; stale failures never erase PAID. */
    @Test void Test_ipn_004() throws Exception {
        var failed=success(); failed.put("vnp_ResponseCode","24"); failed.put("vnp_TransactionStatus","02");
        assertThat(ipn(failed)).isEqualTo("00"); assertThat(financial()).isEqualTo("FAILED");
        assertThat(ipn(failed)).isEqualTo("02");
        assertThat(ipn(success())).isEqualTo("00"); assertThat(financial()).isEqualTo("PAID");
        ipn(failed); assertThat(financial()).isEqualTo("PAID"); assertThat(state()).isEqualTo("PENDING");
    }
    /** Reversal, suspicious and inconsistent statuses stay unresolved and do not unlock shipment submission. */
    @Test void Test_ipn_005() throws Exception {
        for (String status:List.of("04","07","01")) {
            var fields=success(); fields.put("vnp_TransactionStatus",status); assertThat(ipn(fields)).isEqualTo("00");
            assertThat(financial()).isEqualTo("UNKNOWN"); assertThat(state()).isEqualTo("WAITING_PAYMENT");
        }
    }
    /** Missing required metadata or impossible dates cannot create a successful payment. */
    @Test void Test_ipn_006() throws Exception {
        for (String name:List.of("vnp_TransactionStatus","vnp_TransactionNo","vnp_PayDate")) {
            var fields=success(); fields.remove(name); assertThat(ipn(fields)).isEqualTo("99");
        }
        var fields=success(); fields.put("vnp_PayDate","20260230120000"); assertThat(ipn(fields)).isEqualTo("99");
        assertThat(financial()).isEqualTo("PENDING");
    }
    /** PAID after confirmed cancellation records the real transaction but never schedules shipment submission. */
    @Test void Test_ipn_007() throws Exception {
        jdbc.update("UPDATE shipments SET cancellation_status='CONFIRMED',cancelled_at=UTC_TIMESTAMP() WHERE shipment_id=?",shipmentId);
        assertThat(ipn(success())).isEqualTo("00"); assertThat(financial()).isEqualTo("PAID");
        assertThat(syncState.tryClaim(shipmentId,Instant.now())).isEmpty(); assertThat(state()).isEqualTo("WAITING_PAYMENT");
    }
    /** Concurrent successful callbacks serialize on shipment and yield one update and one replay. */
    @Test void Test_ipn_008() throws Exception {
        var barrier=new CyclicBarrier(2); var pool=Executors.newFixedThreadPool(2);
        try {
            var a=pool.submit(()->{barrier.await(10,TimeUnit.SECONDS);return ipn(success());});
            var b=pool.submit(()->{barrier.await(10,TimeUnit.SECONDS);return ipn(success());});
            assertThat(List.of(a.get(20,TimeUnit.SECONDS),b.get(20,TimeUnit.SECONDS))).containsExactlyInAnyOrder("00","02");
            assertThat(financial()).isEqualTo("PAID");
        } finally {pool.shutdownNow();}
    }
    /** Return ignores forged success and arbitrary redirect targets, and never changes financial state. */
    @Test void Test_return_001() throws Exception {
        mvc.perform(get("/api/v1/payments/vnpay/return").param("vnp_ResponseCode","00").param("redirect","https://attacker.invalid"))
                .andExpect(status().isFound()).andExpect(header().string("Location","http://localhost:5173/dashboard/payments/result"));
        assertThat(financial()).isEqualTo("PENDING"); assertThat(state()).isEqualTo("WAITING_PAYMENT");
    }
    /** Only a verified local PAID enables VNPAY claim, with one actual shipping submission after repeated sync calls. */
    @Test void Test_sync_001() throws Exception {
        jdbc.update("UPDATE shipments SET sync_status='PENDING' WHERE shipment_id=?",shipmentId);
        assertThat(syncState.candidates(Instant.now(),100)).doesNotContain(shipmentId);
        assertThat(syncState.tryClaim(shipmentId,Instant.now())).isEmpty();
        jdbc.update("UPDATE shipments SET sync_status='WAITING_PAYMENT' WHERE shipment_id=?",shipmentId);
        assertThat(ipn(success())).isEqualTo("00");
        when(shipping.submit(any(),anyString())).thenReturn(new SubmissionResult(OperationOutcome.CONFIRMED));
        sync.sync(shipmentId); sync.sync(shipmentId);
        verify(shipping,times(1)).submit(any(),anyString()); assertThat(state()).isEqualTo("SYNCED"); assertThat(financial()).isEqualTo("PAID");
    }

    /** Shipping transport failure preserves PAID and an unresolved submission; IPN replay never resets the sync attempt. */
    @Test void Test_sync_002() throws Exception {
        assertThat(ipn(success())).isEqualTo("00");
        when(shipping.submit(any(),anyString())).thenThrow(new com.dcpost.customer.integration.common.IntegrationException(
                com.dcpost.customer.integration.common.IntegrationException.Kind.READ_TIMEOUT, true));
        sync.sync(shipmentId); assertThat(financial()).isEqualTo("PAID"); assertThat(state()).isEqualTo("UNKNOWN");
        assertThat(ipn(success())).isEqualTo("02"); assertThat(state()).isEqualTo("UNKNOWN");
        sync.sync(shipmentId); verify(shipping,times(1)).submit(any(),anyString());
    }

    void due() { jdbc.update("UPDATE payments SET payment_status='UNKNOWN',next_check_at='2020-01-01' WHERE payment_id=?",payment.getId()); }
    VnPayQueryClient.QueryResult result(String code,String type,String status) {
        return new VnPayQueryClient.QueryResult(payment.getTransactionRef(),"TEST0001",new BigDecimal("25000"),code,type,status,
                "0000123456",Instant.parse("2026-11-29T05:05:00Z"));
    }
    /** Query executes after claim commit and authenticated success shares IPN's atomic paid/sync update. */
    @Test void Test_reconcile_001() {
        due();
        when(providerQuery.query(any())).thenAnswer(call -> {
            assertThat(org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            assertThat(jdbc.queryForObject("SELECT next_check_at>UTC_TIMESTAMP() FROM payments WHERE payment_id=?",Boolean.class,payment.getId())).isTrue();
            return result("00","01","00");
        });
        reconciliation.reconcile(payment.getId()); assertThat(financial()).isEqualTo("PAID"); assertThat(state()).isEqualTo("PENDING");
        reconciliation.reconcile(payment.getId()); verify(providerQuery,times(1)).query(any());
    }
    /** API success is insufficient: pending, not-found, refund and suspicious results never permit a new charge. */
    @Test void Test_reconcile_002() {
        for (var facts:List.of(List.of("00","01","01"),List.of("91","01","00"),List.of("00","02","00"),List.of("00","01","07"))) {
            due(); when(providerQuery.query(any())).thenReturn(result(facts.get(0),facts.get(1),facts.get(2)));
            reconciliation.reconcile(payment.getId()); assertThat(financial()).isEqualTo("UNKNOWN"); assertThat(state()).isEqualTo("WAITING_PAYMENT");
            assertThat(payments.findById(payment.getId()).orElseThrow().getNextCheckAt()).isAfter(Instant.now());
        }
    }
    /** Transport/authentication errors and local expiry remain unresolved; no blind payment retry. */
    @Test void Test_reconcile_003() {
        due(); jdbc.update("UPDATE payments SET expires_at='2020-01-01' WHERE payment_id=?",payment.getId());
        when(providerQuery.query(any())).thenThrow(new IllegalStateException("provider unavailable"));
        reconciliation.reconcile(payment.getId()); assertThat(financial()).isEqualTo("UNKNOWN"); assertThat(state()).isEqualTo("WAITING_PAYMENT");
    }
    /** Newer committed IPN wins over an older query failure in flight. */
    @Test void Test_reconcile_004() {
        due(); when(providerQuery.query(any())).thenAnswer(call -> { assertThat(ipn(success())).isEqualTo("00"); return result("00","01","02"); });
        reconciliation.reconcile(payment.getId()); assertThat(financial()).isEqualTo("PAID"); assertThat(state()).isEqualTo("PENDING");
    }
    /** Two actual workers claim one attempt; after a crash the persisted lease permits later recovery. */
    @Test void Test_reconcile_005() throws Exception {
        due(); var barrier=new CyclicBarrier(2); var pool=Executors.newFixedThreadPool(2);
        try {
            var a=pool.submit(()->{barrier.await(10,TimeUnit.SECONDS);return reconciliationState.tryClaim(payment.getId());});
            var b=pool.submit(()->{barrier.await(10,TimeUnit.SECONDS);return reconciliationState.tryClaim(payment.getId());});
            assertThat(List.of(a.get(20,TimeUnit.SECONDS),b.get(20,TimeUnit.SECONDS)).stream().filter(Optional::isPresent).count()).isEqualTo(1);
        } finally {pool.shutdownNow();}
        assertThat(reconciliationState.tryClaim(payment.getId())).isEmpty();
        jdbc.update("UPDATE payments SET next_check_at='2020-01-01' WHERE payment_id=?",payment.getId());
        assertThat(reconciliationState.tryClaim(payment.getId())).isPresent();
    }
    /** Verified query failure resolves the attempt, and success after cancellation preserves payment without sending. */
    @Test void Test_reconcile_006() {
        due(); when(providerQuery.query(any())).thenReturn(result("00","01","02"));
        reconciliation.reconcile(payment.getId()); assertThat(financial()).isEqualTo("FAILED");
        due(); jdbc.update("UPDATE shipments SET cancellation_status='CONFIRMED',cancelled_at=UTC_TIMESTAMP() WHERE shipment_id=?",shipmentId);
        when(providerQuery.query(any())).thenReturn(result("00","01","00")); reconciliation.reconcile(payment.getId());
        assertThat(financial()).isEqualTo("PAID"); assertThat(syncState.tryClaim(shipmentId,Instant.now())).isEmpty();
    }
    /** Mismatched verified query data cannot update this local financial record. */
    @Test void Test_reconcile_007() {
        due(); when(providerQuery.query(any())).thenReturn(new VnPayQueryClient.QueryResult(payment.getTransactionRef(),"TEST0001",BigDecimal.ONE,
                "00","01","00","123",Instant.now()));
        reconciliation.reconcile(payment.getId()); assertThat(financial()).isEqualTo("UNKNOWN"); assertThat(state()).isEqualTo("WAITING_PAYMENT");
    }
    /** A definitely unsent connection timeout can retry a paid VNPAY, but cancellation blocks recovery resubmission. */
    @Test void Test_sync_003() throws Exception {
        assertThat(ipn(success())).isEqualTo("00");
        var claim=syncState.tryClaim(shipmentId,Instant.now()).orElseThrow();
        syncState.fail(claim,com.dcpost.customer.integration.common.IntegrationException.Kind.CONNECT_TIMEOUT,Instant.now());
        assertThat(state()).isEqualTo("PENDING"); assertThat(financial()).isEqualTo("PAID");
        jdbc.update("UPDATE shipments SET sync_status='UNKNOWN',sync_next_attempt_at=NULL WHERE shipment_id=?",shipmentId);
        var recovery=syncState.tryRecoveryClaim(shipmentId,Instant.now()).orElseThrow();
        syncState.finishRecovery(recovery,SubmissionLookup.Status.NOT_FOUND,true,Instant.now()); assertThat(state()).isEqualTo("PENDING");
        jdbc.update("UPDATE shipments SET sync_status='UNKNOWN',sync_next_attempt_at=NULL WHERE shipment_id=?",shipmentId);
        recovery=syncState.tryRecoveryClaim(shipmentId,Instant.now()).orElseThrow();
        jdbc.update("UPDATE shipments SET cancellation_status='CONFIRMED',cancelled_at=UTC_TIMESTAMP() WHERE shipment_id=?",shipmentId);
        syncState.finishRecovery(recovery,SubmissionLookup.Status.NOT_FOUND,true,Instant.now()); assertThat(state()).isEqualTo("BLOCKED");
    }
    /** A restarted worker's current lease survives both success and failure returned by a previous worker. */
    @Test void Test_reconcile_008() {
        due(); var old=reconciliationState.tryClaim(payment.getId()).orElseThrow();
        jdbc.update("UPDATE payments SET next_check_at='2020-01-01' WHERE payment_id=?",payment.getId());
        var current=reconciliationState.tryClaim(payment.getId()).orElseThrow();
        assertThat(current.leaseUntil()).isNotEqualTo(old.leaseUntil());
        notifications.applyQuery(old,result("00","01","00")); notifications.applyQuery(old,null);
        assertThat(financial()).isEqualTo("UNKNOWN");
        assertThat(payments.findById(payment.getId()).orElseThrow().getNextCheckAt()).isEqualTo(current.leaseUntil());
        notifications.applyQuery(current,result("00","01","00")); assertThat(financial()).isEqualTo("PAID");
    }
}
