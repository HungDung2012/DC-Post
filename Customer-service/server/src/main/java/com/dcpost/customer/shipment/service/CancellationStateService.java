package com.dcpost.customer.shipment.service;

import com.dcpost.customer.shipment.dto.*;
import com.dcpost.customer.shipment.entity.Shipment;
import com.dcpost.customer.shipment.model.*;
import com.dcpost.customer.shipment.repository.ShipmentRepository;
import com.dcpost.customer.shipment.config.ShipmentSyncProperties;
import com.dcpost.customer.integration.shipping.dto.OperationOutcome;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;

@Service
@Transactional(propagation=Propagation.REQUIRES_NEW)
public class CancellationStateService {
    public enum Action { SEND, LOOKUP_SUBMISSION, LOOKUP_CANCELLATION }
    public record Claim(long shipmentId,String trackingCode,String requestKey,String reason,Instant leaseUntil,Action action) {
        public String externalKey() { return "cancel:"+trackingCode+":"+requestKey; }
    }
    private final ShipmentRepository shipments;
    private final ShipmentSyncProperties policy;
    private final Clock clock;
    public CancellationStateService(ShipmentRepository shipments,ShipmentSyncProperties policy,Clock clock) {
        this.shipments=shipments;this.policy=policy;this.clock=clock;
    }
    private Instant now() { return clock.instant().truncatedTo(ChronoUnit.MICROS); }

    @Transactional(readOnly=true,propagation=Propagation.REQUIRES_NEW)
    public List<Long> candidates(Instant timestamp,int limit) {
        if(limit<1 || limit>100) throw new IllegalArgumentException("Cancellation batch size must be between 1 and 100");
        return shipments.findCancellationCandidates(timestamp.truncatedTo(ChronoUnit.MICROS),limit);
    }

    public CancellationResponse request(long customerId,int actor,long id,String key,String reason) {
        var shipment=shipments.findLockedById(id).filter(s->Objects.equals(s.getCustomerId(),customerId))
                .orElseThrow(()->new ShipmentQueryException(ShipmentQueryException.Code.SHIPMENT_NOT_FOUND));
        if(shipment.getCancellationStatus()!=CancellationStatus.NONE || shipment.getCancellationRequestKey()!=null) {
            if(!key.equals(shipment.getCancellationRequestKey()) || !reason.equals(shipment.getCancelReason()))
                throw new CancellationException(CancellationException.Code.CANCELLATION_CONFLICT);
            return CancellationResponse.from(shipment);
        }
        boolean local=(shipment.getSyncStatus()==SyncStatus.WAITING_PAYMENT || shipment.getSyncStatus()==SyncStatus.PENDING)
                && shipment.getSyncAttemptCount()==0 && shipment.getSyncStartedAt()==null;
        shipment.requestCancellation(key,reason,now());
        if(local) shipment.confirmCancellation(CancellationSource.LOCAL,actor,now());
        return CancellationResponse.from(shipment);
    }

    public Optional<Claim> claim(long id) {
        var shipment=shipments.findLockedById(id).orElse(null);
        var timestamp=now();
        if(shipment==null || !Set.of(CancellationStatus.REQUESTED,CancellationStatus.UNKNOWN).contains(shipment.getCancellationStatus())
                || shipment.getCancellationNextCheckAt()!=null && shipment.getCancellationNextCheckAt().isAfter(timestamp))
            return Optional.empty();
        var lease=timestamp.plus(policy.processingTimeout());
        var action=shipment.getCancellationStatus()==CancellationStatus.UNKNOWN ? Action.LOOKUP_CANCELLATION
                : shipment.getSyncStatus()==SyncStatus.SYNCED ? Action.SEND : Action.LOOKUP_SUBMISSION;
        shipment.claimCancellation(action==Action.SEND,lease);
        return Optional.of(new Claim(id,shipment.getTrackingCode(),shipment.getCancellationRequestKey(),
                shipment.getCancelReason(),lease,action));
    }

    public boolean foundSubmission(Claim claim) {
        var shipment=current(claim);
        if(shipment==null || claim.action()!=Action.LOOKUP_SUBMISSION) return false;
        shipment.acceptSubmissionForCancellation(now());
        return true;
    }

    public void finish(Claim claim,OperationOutcome result) {
        var shipment=current(claim);
        if(shipment==null) return;
        if(result==OperationOutcome.CONFIRMED)
            shipment.confirmCancellation(CancellationSource.EXTERNAL,Math.toIntExact(shipment.getCustomerId()),now());
        else if(result==OperationOutcome.REJECTED) shipment.rejectCancellation(now());
        else shipment.deferCancellation(now().plus(policy.reconciliationDelay()));
    }

    private Shipment current(Claim claim) {
        return shipments.findLockedById(claim.shipmentId()).filter(s->
                Objects.equals(s.getCancellationRequestKey(),claim.requestKey())
                && Objects.equals(s.getCancellationNextCheckAt(),claim.leaseUntil())
                && s.getCancellationStatus()==(claim.action()==Action.LOOKUP_SUBMISSION
                    ? CancellationStatus.REQUESTED : CancellationStatus.UNKNOWN)).orElse(null);
    }

    @Transactional(readOnly=true,propagation=Propagation.REQUIRES_NEW)
    public CancellationResponse read(long customerId,long id) {
        return shipments.findByIdAndCustomerId(id,customerId).map(CancellationResponse::from)
                .orElseThrow(()->new ShipmentQueryException(ShipmentQueryException.Code.SHIPMENT_NOT_FOUND));
    }
}
