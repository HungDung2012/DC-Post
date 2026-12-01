package com.dcpost.customer.shipment.service;

import com.dcpost.customer.shipment.dto.*;
import com.dcpost.customer.integration.shipping.ShippingClient;
import jakarta.validation.Validator;
import jakarta.validation.ConstraintViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

@Service
@Transactional(propagation=Propagation.NEVER)
public class ShipmentCancellationService {
    private final CancellationStateService state;
    private final ShippingClient shipping;
    private final Validator validator;
    public ShipmentCancellationService(CancellationStateService state,ShippingClient shipping,Validator validator) {
        this.state=state;this.shipping=shipping;this.validator=validator;
    }
    public CancellationResponse cancel(long customerId,long id,String key,CancelShipmentRequest request) {
        int actor;
        try { actor=Math.toIntExact(customerId); }
        catch(ArithmeticException exception) { throw new CancellationException(CancellationException.Code.INVALID_CANCELLATION); }
        if(actor<=0 || key==null || !key.matches("[!-~]{1,128}") || request==null)
            throw new CancellationException(CancellationException.Code.INVALID_CANCELLATION);
        var violations=validator.validate(request);
        if(!violations.isEmpty()) throw new ConstraintViolationException(violations);
        state.request(customerId,actor,id,key,request.reason());
        process(id);
        return state.read(customerId,id);
    }
    public void process(long id) {
        var claim=state.claim(id);
        if(claim.isEmpty()) return;
        var work=claim.get();
        com.dcpost.customer.integration.shipping.dto.OperationOutcome outcome=null;
        try {
            if(work.action()==CancellationStateService.Action.SEND) {
                var result=shipping.cancel(work.trackingCode(),work.externalKey(),work.reason());
                if(result!=null) outcome=result.outcome();
            } else if(work.action()==CancellationStateService.Action.LOOKUP_SUBMISSION) {
                var result=shipping.findSubmission(work.trackingCode());
                if(result!=null && result.status()==com.dcpost.customer.integration.shipping.dto.SubmissionLookup.Status.FOUND) {
                    if(state.foundSubmission(work)) process(id);
                    return;
                }
            } else {
                var result=shipping.findCancellation(work.trackingCode(),work.externalKey());
                if(result!=null && result.status()!=null) outcome=switch(result.status()) {
                    case CONFIRMED -> com.dcpost.customer.integration.shipping.dto.OperationOutcome.CONFIRMED;
                    case REJECTED -> com.dcpost.customer.integration.shipping.dto.OperationOutcome.REJECTED;
                    case UNKNOWN, UNSUPPORTED -> com.dcpost.customer.integration.shipping.dto.OperationOutcome.UNKNOWN;
                };
            }
        } catch(RuntimeException exception) {
            // The command may have reached Shipping. Keep UNKNOWN and reconcile rather than resend.
        }
        state.finish(work,outcome);
    }
}
