package com.dcpost.customer.payment;

import com.dcpost.customer.payment.entity.Payment;
import com.dcpost.customer.payment.model.PaymentStatus;
import com.dcpost.customer.payment.repository.PaymentRepository;
import com.dcpost.customer.refund.entity.Refund;
import com.dcpost.customer.refund.model.RefundStatus;
import com.dcpost.customer.refund.repository.RefundRepository;
import com.dcpost.customer.shipment.entity.Shipment;
import com.dcpost.customer.shipment.model.*;
import com.dcpost.customer.shipment.repository.ShipmentRepository;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import static org.assertj.core.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
class FinancialPersistenceIT {
    @Autowired PaymentRepository payments;
    @Autowired RefundRepository refunds;
    @Autowired ShipmentRepository shipments;
    @Autowired PlatformTransactionManager transactions;
    @Autowired EntityManager entityManager;
    @Autowired JdbcTemplate jdbc;
    private long shipmentId;
    private final Instant now = Instant.parse("2026-11-29T05:00:00Z");

    @BeforeEach void seed() {
        var contact = new Shipment.Contact("Financial fixture", "0900000000", "Fixture address");
        var shipment = new Shipment(null, "DC" + UUID.randomUUID().toString().replace("-", ""), contact, contact,
                new Shipment.Parcel(BigDecimal.ONE, BigDecimal.TEN, BigDecimal.TEN, BigDecimal.TEN),
                new BigDecimal("25000"), PickupMethod.DROP_OFF, CreationChannel.COUNTER, PaymentMethod.VNPAY, 1,
                new Shipment.Creation("test:financial", UUID.randomUUID().toString(), "0".repeat(64), "counter", 1), null, now);
        shipmentId = shipments.saveAndFlush(shipment).getId();
    }

    @AfterEach void cleanup() {
        jdbc.update("DELETE r FROM refunds r JOIN payments p ON p.payment_id=r.payment_id WHERE p.shipment_id=?", shipmentId);
        jdbc.update("DELETE FROM payments WHERE shipment_id=?", shipmentId);
        jdbc.update("DELETE FROM shipments WHERE shipment_id=?", shipmentId);
    }

    private TransactionTemplate tx() { return new TransactionTemplate(transactions); }
    private Payment payment() {
        return new Payment(shipmentId, new BigDecimal("25000"), PaymentMethod.VNPAY,
                UUID.randomUUID().toString().replace("-", ""), "TEST0001", "20261129120000", now.plusSeconds(900), now);
    }

    /** JPA preserves merchant, original date, exact money, UTC times and local enum independently of sync. */
    @Test void Test_persistPayment_001() {
        long id = payments.saveAndFlush(payment()).getId();
        var stored = payments.findById(id).orElseThrow();
        assertThat(stored.getShipmentId()).isEqualTo(shipmentId);
        assertThat(stored.getAmount()).isEqualByComparingTo("25000.00");
        assertThat(stored.getPaymentMethod()).isEqualTo(PaymentMethod.VNPAY);
        assertThat(stored.getStatus()).isEqualTo(PaymentStatus.PENDING);
        assertThat(stored.getMerchantCode()).isEqualTo("TEST0001");
        assertThat(stored.getProviderCreatedDate()).isEqualTo("20261129120000");
        assertThat(stored.getCreatedAt()).isEqualTo(now); assertThat(stored.getUpdatedAt()).isEqualTo(now);
        assertThat(stored.getExpiresAt()).isEqualTo(now.plusSeconds(900));
        assertThat(stored.getNextCheckAt()).isEqualTo(now.plusSeconds(900));
        assertThat(shipments.findById(shipmentId).orElseThrow().getSyncStatus()).isEqualTo(SyncStatus.WAITING_PAYMENT);
        assertThat(payments.findByTransactionRef(stored.getTransactionRef())).map(Payment::getId).contains(id);
    }

    /** Persisted provider results hydrate without confusing API response, transaction status and refund identity. */
    @Test void Test_persistPayment_002() {
        long id = payments.saveAndFlush(payment()).getId();
        jdbc.update("UPDATE payments SET payment_status='PAID',provider_transaction_id='000123',response_code='00',provider_transaction_status='00',paid_at=? WHERE payment_id=?", java.sql.Timestamp.from(now), id);
        var stored = payments.findById(id).orElseThrow();
        assertThat(stored.getStatus()).isEqualTo(PaymentStatus.PAID);
        assertThat(stored.getProviderTransactionId()).isEqualTo("000123");
        assertThat(stored.getResponseCode()).isEqualTo("00"); assertThat(stored.getProviderTransactionStatus()).isEqualTo("00");
        assertThat(stored.getPaidAt()).isEqualTo(now);
    }

    /** Pending/unknown and paid block attempts; failed/expired history remains queryable but does not block. */
    @Test void Test_findBlockingAttempts_001() {
        var expected = new HashSet<Long>();
        for (PaymentStatus status : PaymentStatus.values()) {
            long id = payments.saveAndFlush(payment()).getId();
            jdbc.update("UPDATE payments SET payment_status=? WHERE payment_id=?", status.name(), id);
            if (Set.of(PaymentStatus.PENDING, PaymentStatus.UNKNOWN, PaymentStatus.PAID).contains(status)) expected.add(id);
        }
        tx().executeWithoutResult(ignored -> {
            shipments.findLockedById(shipmentId).orElseThrow();
            assertThat(payments.findBlockingAttempts(shipmentId)).extracting(Payment::getId).containsExactlyInAnyOrderElementsOf(expected);
            assertThat(payments.findBlockingAttempts(Long.MAX_VALUE)).isEmpty();
        });
        assertThat(payments.count()).isGreaterThanOrEqualTo(5);
    }

    /** Two creators holding the same shipment lock can insert only one unresolved attempt. */
    @Test void Test_findBlockingAttempts_002() throws Exception {
        var executor = Executors.newFixedThreadPool(2);
        var start = new CyclicBarrier(2);
        var created = new AtomicInteger();
        try {
            List<Future<?>> futures = new ArrayList<>();
            for (int i = 0; i < 2; i++) futures.add(executor.submit(() -> {
                tx().executeWithoutResult(ignored -> {
                    // Establish a repeatable-read snapshot before obtaining the serialization lock.
                    entityManager.createNativeQuery("SELECT COUNT(*) FROM payments").getSingleResult();
                    try { start.await(10, TimeUnit.SECONDS); } catch (Exception e) { throw new RuntimeException(e); }
                    shipments.findLockedById(shipmentId).orElseThrow();
                    if (payments.findBlockingAttempts(shipmentId).isEmpty()) {
                        payments.saveAndFlush(payment()); created.incrementAndGet();
                    }
                });
            }));
            for (var future : futures) future.get(20, TimeUnit.SECONDS);
            assertThat(created.get()).isEqualTo(1);
            assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM payments WHERE shipment_id=?", Integer.class, shipmentId)).isEqualTo(1);
        } finally { executor.shutdownNow(); }
    }

    /** A claim commits PROCESSING; competing workers and restart cannot claim it again. */
    @Test void Test_claimRefund_001() throws Exception {
        long p = payments.saveAndFlush(payment()).getId();
        long r = refunds.saveAndFlush(new Refund(p, new BigDecimal("25000"), "firstRequest", now)).getId();
        var executor = Executors.newFixedThreadPool(2);
        var start = new CyclicBarrier(2);
        try {
            List<Future<Integer>> futures = new ArrayList<>();
            for (int i = 0; i < 2; i++) futures.add(executor.submit(() -> {
                start.await(10, TimeUnit.SECONDS);
                return tx().execute(ignored -> refunds.claimPending(r, now.plusSeconds(1)));
            }));
            int count = 0; for (var f : futures) count += f.get(20, TimeUnit.SECONDS);
            assertThat(count).isEqualTo(1);
            int reclaimed = tx().execute(ignored -> refunds.claimPending(r, now.plusSeconds(2)));
            assertThat(reclaimed).isZero();
            assertThat(refunds.findByPaymentId(p)).map(Refund::getStatus).contains(RefundStatus.PROCESSING);
            assertThat(refunds.findById(r).orElseThrow().getUpdatedAt()).isEqualTo(now.plusSeconds(1));
        } finally { executor.shutdownNow(); }
    }

    /** Atomic claim refuses final states and missing IDs instead of resubmitting a financial operation. */
    @Test void Test_claimRefund_002() {
        for (RefundStatus status : List.of(RefundStatus.SUCCESS, RefundStatus.FAILED)) {
            long p = payments.saveAndFlush(payment()).getId();
            long r = refunds.saveAndFlush(new Refund(p, new BigDecimal("25000"), UUID.randomUUID().toString().replace("-", ""), now)).getId();
            jdbc.update("UPDATE refunds SET refund_status=? WHERE refund_id=?", status.name(), r);
            int claimed = tx().execute(ignored -> refunds.claimPending(r, now));
            assertThat(claimed).isZero();
        }
        int missing = tx().execute(ignored -> refunds.claimPending(Long.MAX_VALUE, now));
        assertThat(missing).isZero();
    }

    /** JSON history preserves original request IDs and provider refund metadata through JPA hydration. */
    @Test void Test_persistRefund_001() {
        long p = payments.saveAndFlush(payment()).getId();
        long r = refunds.saveAndFlush(new Refund(p, new BigDecimal("25000"), "originalRequest", now)).getId();
        jdbc.update("UPDATE refunds SET request_metadata='[{\"requestId\":\"originalRequest\",\"requestCreateDate\":\"20261129120000\"},{\"requestId\":\"secondRequest\",\"responseCode\":\"94\"}]',provider_transaction_id='000987',response_code='00',provider_transaction_status='05',next_check_at=?,failure_reason='AWAITING_CONFIRMATION' WHERE refund_id=?", java.sql.Timestamp.from(now.plusSeconds(60)), r);
        var stored = refunds.findById(r).orElseThrow();
        assertThat(stored.getPaymentId()).isEqualTo(p); assertThat(stored.getRequestId()).isEqualTo("originalRequest");
        assertThat(stored.getRefundAmount()).isEqualByComparingTo("25000");
        assertThat(stored.getRequestMetadata()).hasSize(2);
        assertThat(stored.getRequestMetadata().getFirst()).containsEntry("requestId", "originalRequest");
        assertThat(stored.getRequestMetadata().get(1)).containsEntry("requestId", "secondRequest");
        assertThat(stored.getProviderTransactionId()).isEqualTo("000987");
        assertThat(stored.getProviderTransactionStatus()).isEqualTo("05"); assertThat(stored.getResponseCode()).isEqualTo("00");
        assertThat(stored.getNextCheckAt()).isEqualTo(now.plusSeconds(60));
        assertThat(stored.getFailureReason()).isEqualTo("AWAITING_CONFIRMATION"); assertThat(stored.getRefundedAt()).isNull();
        assertThat(stored.getCreatedAt()).isEqualTo(now); assertThat(stored.getUpdatedAt()).isEqualTo(now);
    }

    /** Domain constructors reject tiny fractions before MySQL can silently round DECIMAL input. */
    @Test void Test_amountValidation_001() {
        for (String amount : List.of("-1", "25000.001", "10000000000000")) {
            assertThatThrownBy(() -> new Payment(shipmentId, new BigDecimal(amount), PaymentMethod.VNPAY,
                    "reference", "TEST0001", "20261129120000", now.plusSeconds(900), now)).isInstanceOf(IllegalArgumentException.class);
            assertThatThrownBy(() -> new Refund(1, new BigDecimal(amount), "request", now)).isInstanceOf(IllegalArgumentException.class);
        }
    }

    /** CASH persistence does not fabricate provider metadata, while invalid refund IDs are rejected locally. */
    @Test void Test_cash_001() {
        var cash = payments.saveAndFlush(new Payment(shipmentId, BigDecimal.ZERO, PaymentMethod.CASH,
                null, null, null, null, now));
        assertThat(payments.findById(cash.getId())).get().extracting(Payment::getMerchantCode).isNull();
        assertThatThrownBy(() -> new Refund(cash.getId(), BigDecimal.ONE, "invalid-request-id", now)).isInstanceOf(IllegalArgumentException.class);
    }

    /** Locking reads and claims require an explicit caller transaction rather than releasing locks between calls. */
    @Test void Test_transactionBoundary_001() {
        assertThatThrownBy(() -> payments.findBlockingAttempts(shipmentId))
                .isInstanceOf(org.springframework.transaction.IllegalTransactionStateException.class);
        assertThatThrownBy(() -> refunds.claimPending(Long.MAX_VALUE, now))
                .isInstanceOf(org.springframework.transaction.IllegalTransactionStateException.class);
    }

    /** Incomplete or impossible original payment metadata cannot create an unreconcilable online attempt. */
    @Test void Test_providerMetadata_001() {
        assertThatThrownBy(() -> new Payment(shipmentId, BigDecimal.ONE, PaymentMethod.VNPAY,
                null, "TEST0001", "20261129120000", now.plusSeconds(900), now)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new Payment(shipmentId, BigDecimal.ONE, PaymentMethod.VNPAY,
                "reference", "TEST0001", "20260230120000", now.plusSeconds(900), now))
                .isInstanceOf(java.time.format.DateTimeParseException.class);
        assertThatThrownBy(() -> new Payment(shipmentId, BigDecimal.ONE, PaymentMethod.VNPAY,
                "reference", "TEST0001", "20261129120000", now, now)).isInstanceOf(IllegalArgumentException.class);
    }
}
