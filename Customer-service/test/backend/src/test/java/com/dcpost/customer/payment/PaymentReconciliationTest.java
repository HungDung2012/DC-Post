package com.dcpost.customer.payment;

import com.dcpost.customer.payment.service.*;
import java.time.*;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class PaymentReconciliationTest {
    /** A worker failure does not prevent remaining due payments from being reconciled. */
    @Test void Test_runBatch_001() {
        var state=mock(PaymentReconciliationStateService.class); var service=mock(PaymentReconciliationService.class);
        var clock=Clock.fixed(Instant.parse("2026-11-29T00:00:00Z"),ZoneOffset.UTC);
        when(state.candidates(clock.instant(),10)).thenReturn(List.of(1L,2L));
        doThrow(new IllegalStateException("unavailable")).when(service).reconcile(1L);
        new PaymentReconciliationScheduler(state,service,clock,10).runBatch();
        verify(service).reconcile(1L); verify(service).reconcile(2L);
    }
    /** Batch limits stay bounded for the low-memory development environment. */
    @Test void Test_configuration_001() {
        assertThatThrownBy(()->new PaymentReconciliationScheduler(null,null,Clock.systemUTC(),0)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(()->new PaymentReconciliationScheduler(null,null,Clock.systemUTC(),101)).isInstanceOf(IllegalArgumentException.class);
    }
    /** Payment scheduling remains enabled independently when shipment scheduling is disabled. */
    @Test void Test_configuration_002() {
        new org.springframework.boot.test.context.runner.ApplicationContextRunner()
                .withUserConfiguration(PaymentReconciliationScheduler.class)
                .withBean(PaymentReconciliationStateService.class,()->mock(PaymentReconciliationStateService.class))
                .withBean(PaymentReconciliationService.class,()->mock(PaymentReconciliationService.class))
                .withBean(Clock.class,Clock::systemUTC)
                .withPropertyValues("customer.shipment.sync.enabled=false","customer.vnpay.reconciliation-initial-delay-ms=60000")
                .run(context -> {
                    assertThat(context).hasSingleBean(PaymentReconciliationScheduler.class);
                    assertThat(context).hasSingleBean(org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor.class);
                });
    }
    /** Explicitly disabled payment scheduling registers no recurring worker. */
    @Test void Test_configuration_003() {
        new org.springframework.boot.test.context.runner.ApplicationContextRunner()
                .withUserConfiguration(PaymentReconciliationScheduler.class)
                .withPropertyValues("customer.vnpay.reconciliation-enabled=false")
                .run(context -> assertThat(context).doesNotHaveBean(PaymentReconciliationScheduler.class));
    }
}
