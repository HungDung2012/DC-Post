package com.dcpost.customer.payment.service;

import com.dcpost.customer.integration.vnpay.*;
import com.dcpost.customer.payment.entity.Payment;
import com.dcpost.customer.payment.model.PaymentStatus;
import com.dcpost.customer.payment.repository.PaymentRepository;
import com.dcpost.customer.shipment.model.PaymentMethod;
import com.dcpost.customer.shipment.repository.ShipmentRepository;
import java.math.BigDecimal;
import java.time.*;
import java.time.format.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PaymentNotificationService {
    private final VnPaySigner signer;
    private final VnPayProperties config;
    private final PaymentRepository payments;
    private final ShipmentRepository shipments;
    private final Clock clock;
    public PaymentNotificationService(VnPaySigner signer, VnPayProperties config, PaymentRepository payments,
            ShipmentRepository shipments, Clock clock) {
        this.signer=signer; this.config=config; this.payments=payments; this.shipments=shipments; this.clock=clock;
    }
    public record Acknowledgement(String RspCode, String Message) {}
    public static Acknowledgement ack(String code) {
        return new Acknowledgement(code, switch(code) {
            case "00" -> "Confirm Success"; case "02" -> "Order already confirmed";
            case "01" -> "Order not found"; case "04" -> "Invalid amount";
            case "97" -> "Invalid signature"; default -> "Unable to confirm";
        });
    }

    @Transactional
    public Acknowledgement receive(Map<String,String[]> parameters) {
        if (!signer.verify(parameters,config.hashSecret())) return ack("97");
        String ref = field(parameters,"vnp_TxnRef");
        if (ref==null || !ref.matches("[A-Za-z0-9]{1,100}")) return ack("99");
        var shipmentId=payments.findShipmentIdByReference(ref);
        if (shipmentId.isEmpty()) return ack("01");
        var shipment=shipments.findLockedById(shipmentId.get()).orElseThrow();
        var payment=payments.findLockedByReference(ref).orElseThrow();
        if (payment.getPaymentMethod()!=PaymentMethod.VNPAY || !Objects.equals(payment.getMerchantCode(),field(parameters,"vnp_TmnCode"))
                || !Objects.equals(config.tmnCode(),payment.getMerchantCode())) return ack("99");
        String amount=field(parameters,"vnp_Amount");
        if (amount==null || !amount.matches("[0-9]{1,12}")) return ack("99");
        if (payment.getAmount().movePointRight(2).compareTo(new BigDecimal(amount))!=0) return ack("04");
        String response=field(parameters,"vnp_ResponseCode"), status=field(parameters,"vnp_TransactionStatus");
        if (response==null || !response.matches("[0-9]{2}") || status==null || !status.matches("[0-9]{2}")) return ack("99");
        String providerId=field(parameters,"vnp_TransactionNo");
        if (providerId!=null && !providerId.matches("[0-9]{1,100}")) return ack("99");
        Instant paidAt=null;
        if (response.equals("00") && status.equals("00")) {
            if (providerId==null || providerId.matches("0+")) return ack("99");
            try { paidAt=parsePayDate(field(parameters,"vnp_PayDate")); }
            catch (DateTimeException | IllegalArgumentException e) { return ack("99"); }
        }
        PaymentStatus target=classify(response,status,false);
        String result=apply(payment,target,response,status,providerId,paidAt);
        if (payment.getStatus()==PaymentStatus.PAID) shipment.enablePaidSync(clock.instant());
        return ack(result);
    }

    @Transactional
    public void applyQuery(PaymentReconciliationStateService.Claim claim,VnPayQueryClient.QueryResult result) {
        var shipmentId=payments.findShipmentId(claim.paymentId());
        if (shipmentId.isEmpty()) return;
        var shipment=shipments.findLockedById(shipmentId.get()).orElseThrow();
        var payment=payments.findLockedById(claim.paymentId()).orElseThrow();
        if (!Set.of(PaymentStatus.PENDING,PaymentStatus.UNKNOWN).contains(payment.getStatus())
                || !Objects.equals(payment.getNextCheckAt(),claim.leaseUntil())) return;
        boolean correlated=result!=null && Objects.equals(result.reference(),payment.getTransactionRef())
                && Objects.equals(result.merchantCode(),payment.getMerchantCode()) && result.amount()!=null
                && payment.getAmount().compareTo(result.amount())==0 && "01".equals(result.transactionType());
        if (!correlated || !"00".equals(result.responseCode())) {
            payment.recordVerifiedResult(PaymentStatus.UNKNOWN,payment.getResponseCode(),payment.getProviderTransactionStatus(),
                    payment.getProviderTransactionId(),null,clock.instant());
            return;
        }
        PaymentStatus target=classify(result.responseCode(),result.transactionStatus(),true);
        if (target==PaymentStatus.PAID && (result.paidAt()==null || result.providerTransactionId()==null
                || !result.providerTransactionId().matches("[0-9]{1,100}") || result.providerTransactionId().matches("0+")))
            target=PaymentStatus.UNKNOWN;
        apply(payment,target,result.responseCode(),result.transactionStatus(),result.providerTransactionId(),result.paidAt());
        // A repeated unresolved result must release the lease and schedule another bounded query.
        if (payment.getStatus()==PaymentStatus.UNKNOWN) payment.deferCheck(clock.instant().plusSeconds(300),clock.instant());
        if (payment.getStatus()==PaymentStatus.PAID) shipment.enablePaidSync(clock.instant());
    }

    private String apply(Payment payment, PaymentStatus target, String response, String status, String providerId, Instant paidAt) {
        if (payment.getStatus()==PaymentStatus.PAID)
            return target==PaymentStatus.PAID && Objects.equals(providerId,payment.getProviderTransactionId()) ? "02" : "99";
        if (payment.getStatus()==target && Objects.equals(response,payment.getResponseCode())
                && Objects.equals(status,payment.getProviderTransactionStatus())
                && Objects.equals(providerId,payment.getProviderTransactionId())) return "02";
        payment.recordVerifiedResult(target,response,status,providerId,paidAt,clock.instant());
        return "00";
    }

    static PaymentStatus classify(String response,String status,boolean query) {
        if ("00".equals(response) && "00".equals(status)) return PaymentStatus.PAID;
        if ("02".equals(status) && (query && "00".equals(response)
                || Set.of("09","10","11","12","13","24","51","65","75","79").contains(response)))
            return "11".equals(response) ? PaymentStatus.EXPIRED : PaymentStatus.FAILED;
        return PaymentStatus.UNKNOWN;
    }
    private String field(Map<String,String[]> parameters,String name) {
        var values=parameters.get(name); return values==null || values.length!=1 ? null : values[0];
    }
    private Instant parsePayDate(String value) {
        if (value==null || !value.matches("[0-9]{14}")) throw new IllegalArgumentException("Invalid payment date");
        return LocalDateTime.parse(value,DateTimeFormatter.ofPattern("uuuuMMddHHmmss").withResolverStyle(ResolverStyle.STRICT))
                .atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toInstant();
    }
}
