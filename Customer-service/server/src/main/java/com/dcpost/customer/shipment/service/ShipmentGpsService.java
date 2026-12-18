package com.dcpost.customer.shipment.service;
import com.dcpost.customer.integration.gps.AdminGpsClient;
import com.dcpost.customer.integration.common.IntegrationException;
import com.dcpost.customer.security.CustomerPrincipal;
import com.dcpost.customer.shipment.dto.ShipmentGpsResponse;
import com.dcpost.customer.shipment.model.*;
import java.time.Clock;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
@Service
public class ShipmentGpsService {
    private final ShipmentReadService reader;
    private final AdminGpsClient client;
    private final Clock clock;
    public ShipmentGpsService(ShipmentReadService reader,AdminGpsClient client,Clock clock) {this.reader=reader;this.client=client;this.clock=clock;}
    @Transactional(propagation=Propagation.NEVER)
    public ShipmentGpsResponse get(CustomerPrincipal principal,long id) {
        var local=reader.detail(principal.userId(),id);
        if(local.cancellationStatus()==CancellationStatus.CONFIRMED || local.syncStatus()==SyncStatus.CANCELLED || local.cancelledAt()!=null)
            return new ShipmentGpsResponse("COMPLETED","CANCELLED",null);
        if(local.syncStatus()!=SyncStatus.SYNCED) return new ShipmentGpsResponse("NOT_SYNCED",null,null);
        try {
            var result=client.get(local.trackingCode(),principal.userId());
            if(result.location()!=null && result.location().recordedAt().isBefore(clock.instant().minusSeconds(120)))
                return new ShipmentGpsResponse("STALE",result.sourceStatus(),result.location());
            return result;
        } catch(IntegrationException error) {return new ShipmentGpsResponse("UNAVAILABLE",null,null);}
    }
}
