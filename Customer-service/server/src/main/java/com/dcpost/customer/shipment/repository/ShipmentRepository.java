package com.dcpost.customer.shipment.repository;

import com.dcpost.customer.shipment.entity.Shipment;
import java.util.Optional;
import java.time.Instant;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.Lock;
import jakarta.persistence.LockModeType;

public interface ShipmentRepository extends JpaRepository<Shipment, Long>, JpaSpecificationExecutor<Shipment> {
    @EntityGraph(attributePaths = "items")
    Optional<Shipment> findByTrackingCode(String trackingCode);
    @EntityGraph(attributePaths = "items")
    List<Shipment> findByTrackingCodeIn(List<String> trackingCodes);
    @Query(value="""
        SELECT shipment_id FROM shipments WHERE cancellation_status IN ('REQUESTED','UNKNOWN')
          AND (cancellation_next_check_at IS NULL OR cancellation_next_check_at<=:now)
        ORDER BY cancellation_next_check_at,shipment_id LIMIT :limit
        """,nativeQuery=true)
    List<Long> findCancellationCandidates(@Param("now") Instant now,@Param("limit") int limit);
    Optional<Shipment> findByCreationRequestScopeAndCreationRequestKey(String scope, String key);
    @EntityGraph(attributePaths = "items")
    Optional<Shipment> findByIdAndCustomerId(long id, long customerId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select shipment from Shipment shipment where shipment.id=:id")
    Optional<Shipment> findLockedById(@Param("id") long id);

    // Caller already holds the shipment lock; read current financial state rather than a repeatable-read snapshot.
    @Query(value = "SELECT COUNT(*) FROM payments WHERE shipment_id=:id AND payment_method='VNPAY' AND payment_status='PAID' FOR UPDATE", nativeQuery = true)
    long countPaidVnPay(@Param("id") long id);

    default boolean hasPaidVnPay(long id) { return countPaidVnPay(id)>0; }

    // Claim holds the shipment row lock and checks verified local financial state atomically.
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
        UPDATE shipments
        SET sync_status='PROCESSING', sync_started_at=:now,
            sync_attempt_count=sync_attempt_count+1, sync_last_error_code=NULL
        WHERE shipment_id=:id AND sync_status='PENDING' AND (payment_method='CASH' OR (payment_method='VNPAY' AND EXISTS (SELECT 1 FROM payments p WHERE p.shipment_id=shipments.shipment_id AND p.payment_method='VNPAY' AND p.payment_status='PAID')))
          AND cancellation_status IN ('NONE','REJECTED') AND cancelled_at IS NULL
          AND sync_attempt_count < :maxAttempts
          AND (sync_next_attempt_at IS NULL OR sync_next_attempt_at <= :now)
        """, nativeQuery = true)
    int claimSync(@Param("id") long id, @Param("now") Instant now, @Param("maxAttempts") int maxAttempts);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
        UPDATE shipments SET sync_status='BLOCKED', sync_last_error_code='SYNC_ATTEMPTS_EXHAUSTED', sync_next_attempt_at=NULL
        WHERE shipment_id=:id AND sync_status='PENDING' AND (payment_method='CASH' OR (payment_method='VNPAY' AND EXISTS (SELECT 1 FROM payments p WHERE p.shipment_id=shipments.shipment_id AND p.payment_method='VNPAY' AND p.payment_status='PAID')))
          AND cancellation_status IN ('NONE','REJECTED') AND cancelled_at IS NULL AND sync_attempt_count >= :maxAttempts
          AND (sync_next_attempt_at IS NULL OR sync_next_attempt_at <= :now)
        """, nativeQuery = true)
    int blockExhaustedSync(@Param("id") long id, @Param("now") Instant now, @Param("maxAttempts") int maxAttempts);

    @Query(value = """
        SELECT shipment_id FROM shipments
        WHERE sync_status='PENDING' AND (payment_method='CASH' OR (payment_method='VNPAY' AND EXISTS (SELECT 1 FROM payments p WHERE p.shipment_id=shipments.shipment_id AND p.payment_method='VNPAY' AND p.payment_status='PAID')))
          AND cancellation_status IN ('NONE','REJECTED') AND cancelled_at IS NULL
          AND (sync_next_attempt_at IS NULL OR sync_next_attempt_at <= :now)
        ORDER BY sync_next_attempt_at, shipment_id
        LIMIT :limit
        """, nativeQuery = true)
    List<Long> findSyncCandidates(@Param("now") Instant now, @Param("limit") int limit);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
        UPDATE shipments
        SET sync_status=:status, sync_last_error_code=:errorCode, sync_next_attempt_at=:nextAttempt
        WHERE shipment_id=:id AND sync_status='PROCESSING'
          AND sync_attempt_count=:attempt AND sync_started_at=:startedAt
        """, nativeQuery = true)
    int finishSync(@Param("id") long id, @Param("attempt") int attempt, @Param("startedAt") Instant startedAt,
            @Param("status") String status, @Param("errorCode") String errorCode, @Param("nextAttempt") Instant nextAttempt);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
        UPDATE shipments SET sync_status='UNKNOWN', sync_last_error_code='SYNC_PROCESSING_INTERRUPTED', sync_next_attempt_at=:now
        WHERE shipment_id=:id AND sync_status='PROCESSING'
          AND (sync_started_at IS NULL OR sync_started_at <= :cutoff)
        """, nativeQuery = true)
    int expireProcessingSync(@Param("id") long id, @Param("cutoff") Instant cutoff, @Param("now") Instant now);

    @Query(value = """
        SELECT shipment_id FROM shipments
        WHERE (sync_status='PROCESSING' AND (sync_started_at IS NULL OR sync_started_at <= :cutoff))
           OR (sync_status='UNKNOWN' AND (sync_next_attempt_at IS NULL OR sync_next_attempt_at <= :now))
        ORDER BY sync_next_attempt_at, shipment_id LIMIT :limit
        """, nativeQuery = true)
    List<Long> findSyncRecoveryCandidates(@Param("now") Instant now, @Param("cutoff") Instant cutoff, @Param("limit") int limit);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
        UPDATE shipments SET sync_started_at=:now, sync_next_attempt_at=:leaseUntil
        WHERE shipment_id=:id AND sync_status='UNKNOWN'
          AND (sync_next_attempt_at IS NULL OR sync_next_attempt_at <= :now)
        """, nativeQuery = true)
    int claimSyncRecovery(@Param("id") long id, @Param("now") Instant now, @Param("leaseUntil") Instant leaseUntil);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
        UPDATE shipments SET sync_status=:status, sync_last_error_code=:errorCode, sync_next_attempt_at=:nextAttempt
        WHERE shipment_id=:id AND sync_status='UNKNOWN'
          AND sync_attempt_count=:attempt AND sync_started_at=:startedAt
        """, nativeQuery = true)
    int finishSyncRecovery(@Param("id") long id, @Param("attempt") int attempt, @Param("startedAt") Instant startedAt,
            @Param("status") String status, @Param("errorCode") String errorCode, @Param("nextAttempt") Instant nextAttempt);
}
