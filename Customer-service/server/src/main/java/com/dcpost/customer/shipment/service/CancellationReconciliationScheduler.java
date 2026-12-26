package com.dcpost.customer.shipment.service;

import java.time.Clock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.*;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.*;

@Component
@EnableScheduling
@ConditionalOnProperty(name="customer.shipment.cancellation.enabled",havingValue="true",matchIfMissing=true)
@Transactional(propagation=Propagation.NEVER)
public class CancellationReconciliationScheduler {
    private static final Logger log=LoggerFactory.getLogger(CancellationReconciliationScheduler.class);
    private final CancellationStateService state;
    private final ShipmentCancellationService service;
    private final Clock clock;
    private final int batchSize;
    public CancellationReconciliationScheduler(CancellationStateService state,ShipmentCancellationService service,Clock clock,
            @Value("${customer.shipment.cancellation.batch-size:10}") int batchSize) {
        if(batchSize<1 || batchSize>100) throw new IllegalArgumentException("Cancellation batch size must be between 1 and 100");
        this.state=state;this.service=service;this.clock=clock;this.batchSize=batchSize;
    }
    @Scheduled(fixedDelayString="${customer.shipment.cancellation.interval-ms:60000}",
            initialDelayString="${customer.shipment.cancellation.initial-delay-ms:60000}")
    public void runBatch() {
        try {
            for(long id:state.candidates(clock.instant(),batchSize)) {
                try { service.process(id); }
                catch(RuntimeException exception) { log.warn("Cancellation reconciliation interrupted ({})",exception.getClass().getSimpleName()); }
            }
        } catch(RuntimeException exception) { log.warn("Cancellation reconciliation scan failed ({})",exception.getClass().getSimpleName()); }
    }
}
