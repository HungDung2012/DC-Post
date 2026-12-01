package com.dcpost.customer.payment.service;
import com.dcpost.customer.integration.vnpay.VnPayQueryClient;
import com.dcpost.customer.integration.config.IntegrationProperties;
import com.dcpost.customer.payment.repository.PaymentRepository;
import com.dcpost.customer.payment.model.PaymentStatus;
import com.dcpost.customer.shipment.model.PaymentMethod;
import com.dcpost.customer.shipment.repository.ShipmentRepository;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
@Service
@Transactional(propagation=Propagation.REQUIRES_NEW)
public class PaymentReconciliationStateService {
    private final PaymentRepository payments;
    private final ShipmentRepository shipments;
    private final Clock clock;
    private final Duration lease;
    public PaymentReconciliationStateService(PaymentRepository payments,ShipmentRepository shipments,Clock clock,IntegrationProperties timeouts) {
        this.payments=payments; this.shipments=shipments; this.clock=clock;
        this.lease=timeouts.connectTimeout().plus(timeouts.readTimeout()).plusSeconds(120);
    }
    public record Claim(long paymentId, Instant leaseUntil, VnPayQueryClient.QueryRequest request) {}
    @Transactional(readOnly=true,propagation=Propagation.REQUIRES_NEW)
    public List<Long> candidates(Instant now,int limit) {
        if (limit<1 || limit>100) throw new IllegalArgumentException("Payment batch size must be between 1 and 100");
        return payments.findReconciliationCandidates(now,limit);
    }
    public Optional<Claim> tryClaim(long paymentId) {
        var shipmentId=payments.findShipmentId(paymentId);
        if (shipmentId.isEmpty() || shipments.findLockedById(shipmentId.get()).isEmpty()) return Optional.empty();
        var payment=payments.findLockedById(paymentId).orElseThrow();
        Instant now=clock.instant().truncatedTo(ChronoUnit.MICROS);
        if (payment.getPaymentMethod()!=PaymentMethod.VNPAY || !Set.of(PaymentStatus.PENDING,PaymentStatus.UNKNOWN).contains(payment.getStatus())
                || payment.getNextCheckAt()!=null && payment.getNextCheckAt().isAfter(now)) return Optional.empty();
        Instant until=now.plus(lease).truncatedTo(ChronoUnit.MICROS);
        payment.deferCheck(until,now);
        return Optional.of(new Claim(paymentId,until,new VnPayQueryClient.QueryRequest(payment.getTransactionRef(),
                payment.getMerchantCode(),payment.getProviderCreatedDate(),payment.getProviderTransactionId())));
    }
}
