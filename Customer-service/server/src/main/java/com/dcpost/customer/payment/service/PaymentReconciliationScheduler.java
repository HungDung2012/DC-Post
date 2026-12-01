package com.dcpost.customer.payment.service;
import java.time.Clock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.*;
@Component
@EnableScheduling
@ConditionalOnProperty(name="customer.vnpay.reconciliation-enabled",havingValue="true",matchIfMissing=true)
@Transactional(propagation=Propagation.NEVER)
public class PaymentReconciliationScheduler {
    private static final Logger log=LoggerFactory.getLogger(PaymentReconciliationScheduler.class);
    private final PaymentReconciliationStateService state;
    private final PaymentReconciliationService service;
    private final Clock clock;
    private final int batchSize;
    public PaymentReconciliationScheduler(PaymentReconciliationStateService state,PaymentReconciliationService service,Clock clock,
            @Value("${customer.vnpay.reconciliation-batch-size:10}") int batchSize) {
        if (batchSize<1 || batchSize>100) throw new IllegalArgumentException("Payment batch size must be between 1 and 100");
        this.state=state; this.service=service; this.clock=clock; this.batchSize=batchSize;
    }
    @Scheduled(fixedDelayString="${customer.vnpay.reconciliation-interval-ms:60000}",
            initialDelayString="${customer.vnpay.reconciliation-initial-delay-ms:60000}")
    public void runBatch() {
        try {
            for (long id:state.candidates(clock.instant(),batchSize)) {
                try { service.reconcile(id); }
                catch (RuntimeException exception) { log.warn("Payment reconciliation interrupted ({})",exception.getClass().getSimpleName()); }
            }
        } catch (RuntimeException exception) { log.warn("Payment reconciliation scan failed ({})",exception.getClass().getSimpleName()); }
    }
}
