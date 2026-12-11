package com.dcpost.customer.refund.repository;

import com.dcpost.customer.refund.entity.Refund;
import java.time.Instant;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

public interface RefundRepository extends JpaRepository<Refund, Long> {
    Optional<Refund> findByPaymentId(long paymentId);

    /**
     * Claim inside a short transaction, persisting request metadata before commit/HTTP in Task 24.
     * A PROCESSING record is never reclaimed for a blind resend after timeout or restart.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query(value = """
        UPDATE refunds SET refund_status='PROCESSING', updated_at=:now
        WHERE refund_id=:id AND refund_status='PENDING'
        """, nativeQuery = true)
    int claimPending(@Param("id") long id, @Param("now") Instant now);
}
