package com.dcpost.customer.shipment.dto;

import com.dcpost.customer.shipment.entity.Shipment;
import com.dcpost.customer.shipment.model.*;
import java.time.Instant;

public record CancellationResponse(long shipmentId,CancellationStatus cancellationStatus,
        CancellationSource cancellationSource,SyncStatus syncStatus,String reason,Instant cancelledAt) {
    public static CancellationResponse from(Shipment shipment) {
        return new CancellationResponse(shipment.getId(),shipment.getCancellationStatus(),shipment.getCancellationSource(),
                shipment.getSyncStatus(),shipment.getCancelReason(),shipment.getCancelledAt());
    }
}
