package com.dcpost.customer.payment.service;

import com.dcpost.customer.integration.vnpay.VnPayClient;
import com.dcpost.customer.payment.dto.VnPayPaymentResponse;
import com.dcpost.customer.payment.entity.Payment;
import com.dcpost.customer.payment.model.PaymentStatus;
import com.dcpost.customer.payment.repository.PaymentRepository;
import com.dcpost.customer.shipment.model.*;
import com.dcpost.customer.shipment.repository.ShipmentRepository;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.dcpost.customer.payment.service.PaymentException.Code.*;

@Service
public class PaymentService {
    private static final Duration PAYMENT_DURATION = Duration.ofMinutes(15);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("yyyyMMddHHmmss")
            .withZone(ZoneId.of("Asia/Ho_Chi_Minh"));
    private final ShipmentRepository shipments;
    private final PaymentRepository payments;
    private final VnPayClient provider;
    private final Clock clock;
    public PaymentService(ShipmentRepository shipments, PaymentRepository payments, VnPayClient provider, Clock clock) {
        this.shipments = shipments; this.payments = payments; this.provider = provider; this.clock = clock;
    }

    @Transactional
    public VnPayPaymentResponse createVnPayPayment(long customerId, long shipmentId, String clientIp) {
        var shipment = shipments.findLockedById(shipmentId)
                .filter(value -> Objects.equals(value.getCustomerId(), customerId))
                .orElseThrow(() -> new PaymentException(SHIPMENT_NOT_FOUND));
        if (shipment.getShippingPayer() == ShippingPayer.RECIPIENT
                || shipment.getPaymentMethod() != PaymentMethod.VNPAY || shipment.getCancelledAt() != null
                || (shipment.getCancellationStatus() != CancellationStatus.NONE
                    && shipment.getCancellationStatus() != CancellationStatus.REJECTED))
            throw new PaymentException(PAYMENT_NOT_ALLOWED);
        var attempts = payments.findBlockingAttempts(shipmentId);
        if (attempts.stream().anyMatch(value -> value.getStatus() == PaymentStatus.PAID))
            throw new PaymentException(PAYMENT_ALREADY_PAID);
        if (shipment.getSyncStatus() != SyncStatus.WAITING_PAYMENT) throw new PaymentException(PAYMENT_NOT_ALLOWED);
        var now = clock.instant().truncatedTo(ChronoUnit.SECONDS);
        Payment payment;
        if (!attempts.isEmpty()) {
            payment = attempts.getFirst();
            if (attempts.size() != 1 || payment.getStatus() != PaymentStatus.PENDING
                    || payment.getPaymentMethod() != PaymentMethod.VNPAY || payment.getExpiresAt() == null
                    || !payment.getExpiresAt().isAfter(now))
                throw new PaymentException(PAYMENT_RECONCILIATION_REQUIRED);
        } else {
            payment = new Payment(shipmentId, shipment.getShippingFee(), PaymentMethod.VNPAY,
                    UUID.randomUUID().toString().replace("-", ""), provider.merchantCode(), TIME.format(now),
                    now.plus(PAYMENT_DURATION), now);
        }
        // PAY requires only local URL signing, so no network runs while the shipment lock is held.
        String url = provider.createPaymentUrl(new VnPayClient.PaymentRequest(payment.getTransactionRef(),
                payment.getAmount(), payment.getMerchantCode(), payment.getProviderCreatedDate(), payment.getExpiresAt(), clientIp));
        if (payment.getId() == null) payment = payments.saveAndFlush(payment);
        return new VnPayPaymentResponse(payment.getId(), url, payment.getExpiresAt());
    }
}
