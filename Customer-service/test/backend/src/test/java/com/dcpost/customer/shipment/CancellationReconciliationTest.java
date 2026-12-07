package com.dcpost.customer.shipment;

import com.dcpost.customer.shipment.service.*;
import java.time.*;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class CancellationReconciliationTest {
    /** One shipment failure cannot prevent reconciliation of the remaining due cancellations. */
    @Test void Test_batch_001() {
        var state=mock(CancellationStateService.class);var service=mock(ShipmentCancellationService.class);
        var clock=Clock.fixed(Instant.parse("2026-11-29T00:00:00Z"),ZoneOffset.UTC);
        when(state.candidates(clock.instant(),10)).thenReturn(List.of(1L,2L));
        doThrow(new IllegalStateException("unavailable")).when(service).process(1L);
        new CancellationReconciliationScheduler(state,service,clock,10).runBatch();
        verify(service).process(1L);verify(service).process(2L);
    }
    /** Batch size is bounded for local low-memory operation. */
    @Test void Test_config_001() {
        assertThatThrownBy(()->new CancellationReconciliationScheduler(null,null,Clock.systemUTC(),0)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(()->new CancellationReconciliationScheduler(null,null,Clock.systemUTC(),101)).isInstanceOf(IllegalArgumentException.class);
    }
    /** Cancellation scheduling remains enabled independently of the submission scheduler. */
    @Test void Test_config_002() {
        new org.springframework.boot.test.context.runner.ApplicationContextRunner()
                .withUserConfiguration(CancellationReconciliationScheduler.class)
                .withBean(CancellationStateService.class,()->mock(CancellationStateService.class))
                .withBean(ShipmentCancellationService.class,()->mock(ShipmentCancellationService.class))
                .withBean(Clock.class,Clock::systemUTC)
                .withPropertyValues("customer.shipment.sync.enabled=false","customer.shipment.cancellation.initial-delay-ms=60000")
                .run(context->{assertThat(context).hasSingleBean(CancellationReconciliationScheduler.class);
                    assertThat(context).hasSingleBean(org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor.class);});
    }
    /** Explicit disablement registers no recurring cancellation worker. */
    @Test void Test_config_003() {
        new org.springframework.boot.test.context.runner.ApplicationContextRunner()
                .withUserConfiguration(CancellationReconciliationScheduler.class)
                .withPropertyValues("customer.shipment.cancellation.enabled=false")
                .run(context->assertThat(context).doesNotHaveBean(CancellationReconciliationScheduler.class));
    }
}
