package com.dcpost.customer.payment;

import com.dcpost.customer.integration.vnpay.*;
import com.dcpost.customer.payment.entity.Payment;
import com.dcpost.customer.payment.repository.PaymentRepository;
import com.dcpost.customer.payment.service.*;
import com.dcpost.customer.shipment.entity.Shipment;
import com.dcpost.customer.shipment.model.*;
import com.dcpost.customer.shipment.repository.ShipmentRepository;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import org.mockito.ArgumentCaptor;
import org.springframework.test.util.ReflectionTestUtils;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class PaymentServiceTest {
    private final ShipmentRepository shipments = mock(ShipmentRepository.class);
    private final PaymentRepository payments = mock(PaymentRepository.class);
    private final VnPayClient provider = mock(VnPayClient.class);
    private final Shipment shipment = mock(Shipment.class);
    private final Instant now = Instant.parse("2026-11-29T05:00:00Z");
    private final PaymentService service = new PaymentService(shipments, payments, provider, Clock.fixed(now, ZoneOffset.UTC));

    @BeforeEach void setup() {
        when(shipments.findLockedById(12)).thenReturn(Optional.of(shipment));
        when(shipment.getCustomerId()).thenReturn(7L); when(shipment.getPaymentMethod()).thenReturn(PaymentMethod.VNPAY);
        when(shipment.getCancellationStatus()).thenReturn(CancellationStatus.NONE);
        when(shipment.getSyncStatus()).thenReturn(SyncStatus.WAITING_PAYMENT);
        when(shipment.getShippingFee()).thenReturn(new BigDecimal("25000"));
        when(payments.findBlockingAttempts(12)).thenReturn(List.of()); when(provider.merchantCode()).thenReturn("TEST0001");
        when(provider.createPaymentUrl(any())).thenReturn("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?signed");
        when(payments.saveAndFlush(any())).thenAnswer(call -> {
            Payment payment = call.getArgument(0); ReflectionTestUtils.setField(payment, "id", 101L); return payment;
        });
    }

    /** Server fee, original GMT+7 date and one immutable expiry form a persisted pending attempt. */
    @Test void Test_createVnPayPayment_001() {
        var result = service.createVnPayPayment(7, 12, "203.0.113.9");
        assertThat(result).isNotNull(); assertThat(result.paymentId()).isEqualTo(101);
        assertThat(result.expiresAt()).isEqualTo(now.plusSeconds(900));
        var saved = ArgumentCaptor.forClass(Payment.class); verify(payments).saveAndFlush(saved.capture());
        assertThat(saved.getValue().getAmount()).isEqualByComparingTo("25000");
        assertThat(saved.getValue().getTransactionRef()).matches("[a-f0-9]{32}");
        assertThat(saved.getValue().getProviderCreatedDate()).isEqualTo("20261129120000");
        var request = ArgumentCaptor.forClass(VnPayClient.PaymentRequest.class); verify(provider).createPaymentUrl(request.capture());
        assertThat(request.getValue().reference()).isEqualTo(saved.getValue().getTransactionRef());
        assertThat(request.getValue().clientIp()).isEqualTo("203.0.113.9");
        var order = inOrder(shipments, payments); order.verify(shipments).findLockedById(12); order.verify(payments).findBlockingAttempts(12);
    }

    /** Retrying a pending attempt keeps reference/amount/date/expiry and does not create another payment. */
    @Test void Test_createVnPayPayment_002() {
        var existing = new Payment(12, new BigDecimal("20000"), PaymentMethod.VNPAY, "oldRef", "TEST0001", "20261129115900", now.plusSeconds(600), now.minusSeconds(60));
        ReflectionTestUtils.setField(existing, "id", 88L); when(payments.findBlockingAttempts(12)).thenReturn(List.of(existing));
        var result = service.createVnPayPayment(7, 12, "203.0.113.9");
        assertThat(result).isNotNull(); assertThat(result.paymentId()).isEqualTo(88);
        assertThat(result.expiresAt()).isEqualTo(now.plusSeconds(600)); verify(payments, never()).saveAndFlush(any());
        var request = ArgumentCaptor.forClass(VnPayClient.PaymentRequest.class); verify(provider).createPaymentUrl(request.capture());
        assertThat(request.getValue().reference()).isEqualTo("oldRef"); assertThat(request.getValue().amount()).isEqualByComparingTo("20000");
        assertThat(request.getValue().providerCreatedDate()).isEqualTo("20261129115900");
    }

    /** Ownership is checked before probing financial or provider configuration details. */
    @Test void Test_createVnPayPayment_003() {
        assertThatThrownBy(() -> service.createVnPayPayment(8, 12, "127.0.0.1")).isInstanceOf(PaymentException.class).hasMessage("SHIPMENT_NOT_FOUND");
        when(shipments.findLockedById(12)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.createVnPayPayment(7, 12, "127.0.0.1")).isInstanceOf(PaymentException.class).hasMessage("SHIPMENT_NOT_FOUND");
        verifyNoInteractions(provider); verify(payments, never()).findBlockingAttempts(anyLong());
    }

    /** CASH, pending cancellation and confirmed cancellation cannot start online payment. */
    @Test void Test_createVnPayPayment_004() {
        when(shipment.getPaymentMethod()).thenReturn(PaymentMethod.CASH);
        assertThatThrownBy(() -> service.createVnPayPayment(7, 12, "127.0.0.1")).hasMessage("PAYMENT_NOT_ALLOWED");
        when(shipment.getPaymentMethod()).thenReturn(PaymentMethod.VNPAY);
        for (var status : List.of(CancellationStatus.REQUESTED, CancellationStatus.UNKNOWN, CancellationStatus.CONFIRMED)) {
            when(shipment.getCancellationStatus()).thenReturn(status);
            assertThatThrownBy(() -> service.createVnPayPayment(7, 12, "127.0.0.1")).hasMessage("PAYMENT_NOT_ALLOWED");
        }
        verifyNoInteractions(provider); verify(payments, never()).saveAndFlush(any());
    }

    @Test void recipientPayerCannotStartSenderPaymentEvenWithInconsistentPaymentState() {
        when(shipment.getShippingPayer()).thenReturn(ShippingPayer.RECIPIENT);
        assertThatThrownBy(() -> service.createVnPayPayment(7, 12, "127.0.0.1"))
                .isInstanceOf(PaymentException.class).hasMessage("PAYMENT_NOT_ALLOWED");
        verifyNoInteractions(payments, provider);
    }

    /** Already-paid or unresolved attempts prevent a second payment, including locally expired pending attempts. */
    @Test void Test_createVnPayPayment_005() {
        var existing = new Payment(12, BigDecimal.ONE, PaymentMethod.VNPAY, "oldRef", "TEST0001", "20261129115900", now.plusSeconds(60), now);
        when(payments.findBlockingAttempts(12)).thenReturn(List.of(existing));
        ReflectionTestUtils.setField(existing, "status", com.dcpost.customer.payment.model.PaymentStatus.PAID);
        assertThatThrownBy(() -> service.createVnPayPayment(7, 12, "127.0.0.1")).hasMessage("PAYMENT_ALREADY_PAID");
        ReflectionTestUtils.setField(existing, "status", com.dcpost.customer.payment.model.PaymentStatus.UNKNOWN);
        assertThatThrownBy(() -> service.createVnPayPayment(7, 12, "127.0.0.1")).hasMessage("PAYMENT_RECONCILIATION_REQUIRED");
        ReflectionTestUtils.setField(existing, "status", com.dcpost.customer.payment.model.PaymentStatus.PENDING);
        ReflectionTestUtils.setField(existing, "expiresAt", now);
        assertThatThrownBy(() -> service.createVnPayPayment(7, 12, "127.0.0.1")).hasMessage("PAYMENT_RECONCILIATION_REQUIRED");
        verifyNoInteractions(provider); verify(payments, never()).saveAndFlush(any());
    }

    /** URL/config failure happens before insertion and cannot create a pending attempt without a usable URL. */
    @Test void Test_createVnPayPayment_006() {
        when(provider.createPaymentUrl(any())).thenThrow(new VnPayException(VnPayException.Code.VNPAY_UNAVAILABLE));
        assertThatThrownBy(() -> service.createVnPayPayment(7, 12, "127.0.0.1")).hasMessage("VNPAY_UNAVAILABLE");
        verify(payments, never()).saveAndFlush(any());
    }
}
