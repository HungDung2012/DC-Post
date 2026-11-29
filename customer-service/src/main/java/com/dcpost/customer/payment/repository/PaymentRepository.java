package com.dcpost.customer.payment.repository;

import com.dcpost.customer.payment.entity.Payment;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {
    Optional<Payment> findByTransactionRef(String transactionRef);

    @Query(value = "SELECT shipment_id FROM payments WHERE transaction_ref=:ref", nativeQuery = true)
    Optional<Long> findShipmentIdByReference(@Param("ref") String reference);

    @Query(value = "SELECT shipment_id FROM payments WHERE payment_id=:id", nativeQuery = true)
    Optional<Long> findShipmentId(@Param("id") long id);

    @Transactional(propagation = Propagation.MANDATORY)
    @Query(value = "SELECT * FROM payments WHERE transaction_ref=:ref FOR UPDATE", nativeQuery = true)
    Optional<Payment> findLockedByReference(@Param("ref") String reference);

    @Transactional(propagation = Propagation.MANDATORY)
    @Query(value = "SELECT * FROM payments WHERE payment_id=:id FOR UPDATE", nativeQuery = true)
    Optional<Payment> findLockedById(@Param("id") long id);

    @Query(value = """
        SELECT payment_id FROM payments WHERE payment_method='VNPAY' AND payment_status IN ('PENDING','UNKNOWN')
          AND (next_check_at IS NULL OR next_check_at<=:now) ORDER BY next_check_at,payment_id LIMIT :limit
        """, nativeQuery = true)
    List<Long> findReconciliationCandidates(@Param("now") java.time.Instant now, @Param("limit") int limit);

    /**
     * Caller must lock the shipment first and keep this read and any new attempt in that transaction.
     * FOR UPDATE performs a current read even after an earlier REPEATABLE READ snapshot.
     * Multiple PAID records are retained if the provider reports an unexpected real payment.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    @Query(value = """
        SELECT * FROM payments WHERE shipment_id=:shipmentId
          AND payment_status IN ('PENDING', 'UNKNOWN', 'PAID')
        ORDER BY payment_id FOR UPDATE
        """, nativeQuery = true)
    List<Payment> findBlockingAttempts(@Param("shipmentId") long shipmentId);
}
