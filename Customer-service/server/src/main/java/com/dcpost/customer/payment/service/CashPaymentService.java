package com.dcpost.customer.payment.service;

import com.dcpost.customer.payment.dto.*;
import com.dcpost.customer.payment.entity.Payment;
import com.dcpost.customer.payment.model.PaymentStatus;
import com.dcpost.customer.payment.repository.PaymentRepository;
import com.dcpost.customer.security.InternalApiKeyFilter.ServicePrincipal;
import com.dcpost.customer.shipment.entity.Shipment;
import com.dcpost.customer.shipment.model.*;
import com.dcpost.customer.shipment.repository.ShipmentRepository;
import jakarta.validation.Validator;
import jakarta.validation.ConstraintViolationException;
import java.sql.SQLException;
import java.time.Clock;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.*;
import org.springframework.transaction.support.TransactionTemplate;
import static com.dcpost.customer.payment.service.PaymentException.Code.*;

@Service
public class CashPaymentService {
    private final ShipmentRepository shipments;
    private final PaymentRepository payments;
    private final Validator validator;
    private final Clock clock;
    private final TransactionTemplate transaction;
    public CashPaymentService(ShipmentRepository shipments, PaymentRepository payments, Validator validator,
            Clock clock, PlatformTransactionManager manager) {
        this.shipments=shipments; this.payments=payments; this.validator=validator; this.clock=clock;
        this.transaction=new TransactionTemplate(manager);
        // Shipment row locks serialize collection; avoid REPEATABLE READ gap locks on empty payment ranges.
        // A concurrent receipt on another shipment is protected by the unique reference instead.
        this.transaction.setIsolationLevel(org.springframework.transaction.TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    @Transactional(propagation=Propagation.NEVER)
    public CashConfirmationResponse confirm(ServicePrincipal principal,long shipmentId,CashConfirmationRequest request) {
        if(principal==null || principal.serviceName()==null
                || !principal.serviceName().matches("[A-Za-z0-9][A-Za-z0-9_.-]{0,63}") || request==null)
            throw new PaymentException(INVALID_CASH_CONFIRMATION);
        var violations=validator.validate(request);
        if(!violations.isEmpty()) throw new ConstraintViolationException(violations);
        String reference="CASH:"+principal.serviceName()+":"+request.receiptReference();
        if(reference.length()>100 || request.amount().stripTrailingZeros().scale()>0)
            throw new PaymentException(INVALID_CASH_CONFIRMATION);
        try {
            return transaction.execute(status -> record(shipmentId,reference,request));
        } catch(DataIntegrityViolationException exception) {
            // Recover only after rollback; the unique receipt also protects different shipment locks.
            for(Throwable cause=exception;cause!=null;cause=cause.getCause()) {
                if(cause instanceof SQLException sql && sql.getErrorCode()==1062 && sql.getMessage()!=null
                        && java.util.regex.Pattern.compile("for key ['`](?:[^'`]+\\.)?uq_payments_transaction_ref['`]")
                                .matcher(sql.getMessage()).find()) throw new PaymentException(CASH_RECEIPT_CONFLICT);
            }
            throw exception;
        }
    }

    private CashConfirmationResponse record(long shipmentId,String reference,CashConfirmationRequest request) {
        var shipment=shipments.findLockedById(shipmentId).orElseThrow(()->new PaymentException(SHIPMENT_NOT_FOUND));
        if(shipment.getPaymentMethod()!=PaymentMethod.CASH) throw new PaymentException(CASH_METHOD_MISMATCH);
        if(shipment.getShippingFee().compareTo(request.amount())!=0) throw new PaymentException(CASH_AMOUNT_MISMATCH);
        var existing=payments.findByTransactionRef(reference);
        if(existing.isPresent()) {
            var payment=existing.get();
            if(payment.getShipmentId()!=shipmentId || payment.getPaymentMethod()!=PaymentMethod.CASH
                    || payment.getAmount().compareTo(request.amount())!=0 || payment.getStatus()!=PaymentStatus.PAID)
                throw new PaymentException(CASH_RECEIPT_CONFLICT);
            return response(payment,shipment,request.receiptReference());
        }
        var blockers=payments.findBlockingAttempts(shipmentId);
        if(blockers.stream().anyMatch(p->p.getStatus()==PaymentStatus.PAID)) throw new PaymentException(CASH_ALREADY_CONFIRMED);
        if(!blockers.isEmpty()) throw new PaymentException(PAYMENT_RECONCILIATION_REQUIRED);
        // Match DATETIME(6) precision so the initial response and persisted receipt replay agree.
        var now=clock.instant().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        var payment=new Payment(shipmentId,shipment.getShippingFee(),PaymentMethod.CASH,reference,null,null,null,now);
        payment.recordVerifiedResult(PaymentStatus.PAID,null,null,null,now,now);
        payments.saveAndFlush(payment);
        return response(payment,shipment,request.receiptReference());
    }

    private CashConfirmationResponse response(Payment payment,Shipment shipment,String receipt) {
        boolean coordination=shipment.getCancelledAt()!=null || shipment.getCancellationStatus()==CancellationStatus.CONFIRMED
                || shipment.getCancellationStatus()==CancellationStatus.REQUESTED || shipment.getCancellationStatus()==CancellationStatus.UNKNOWN;
        return new CashConfirmationResponse(payment.getId(),shipment.getId(),payment.getAmount(),payment.getStatus(),receipt,coordination,payment.getPaidAt());
    }
}
