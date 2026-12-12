package com.dcpost.customer.publicapi;

import com.dcpost.customer.integration.common.IntegrationException;
import com.dcpost.customer.integration.shipping.ShippingClient;
import com.dcpost.customer.integration.warehouse.WarehouseClient;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/public")
public class PublicShippingController {
    private final WarehouseClient warehouse;
    private final ShippingClient shipping;
    public PublicShippingController(WarehouseClient warehouse,ShippingClient shipping){this.warehouse=warehouse;this.shipping=shipping;}
    public record Directory(List<Location> items) {}
    public record Location(int warehouseId, String name, String address,
            @JsonInclude(JsonInclude.Include.NON_NULL) BigDecimal latitude,
            @JsonInclude(JsonInclude.Include.NON_NULL) BigDecimal longitude,
            @JsonInclude(JsonInclude.Include.NON_NULL) String addressNote) {
        public Location(int warehouseId, String name, String address) {
            this(warehouseId, name, address, null, null, null);
        }
    }
    public record Event(String sourceStatus,Instant occurredAt,String area) {}
    public record Tracking(String trackingCode,String sourceStatus,Instant updatedAt,List<Event> publicEvents) {}
    @GetMapping("/warehouses/drop-off")
    public Directory dropOff(){
        try { return new Directory(warehouse.getDropOffLocations().stream()
            .map(location->new Location(Integer.parseInt(location.externalId()), location.name(), location.address(),
                    location.latitude(), location.longitude(), location.addressNote())).toList()); }
        catch(IntegrationException|IllegalArgumentException e){throw new PublicShippingException("WAREHOUSE_UNAVAILABLE",503);}
    }
    @GetMapping("/tracking/{code}")
    public Tracking tracking(@PathVariable String code){
        if(!code.matches("[A-Za-z0-9][A-Za-z0-9_-]{0,63}")) throw new PublicShippingException("INVALID_TRACKING_CODE",400);
        try {
            var result=shipping.getPublicTracking(code);
            if(result==null || !code.equals(result.trackingCode()) || result.sourceStatus()==null
                || result.updatedAt()==null || result.publicEvents()==null) throw new PublicShippingException("SHIPPING_UNAVAILABLE",503);
            return new Tracking(result.trackingCode(),result.sourceStatus(),result.updatedAt(),result.publicEvents().stream()
                .map(event->new Event(event.sourceStatus(),event.occurredAt(),event.area())).toList());
        } catch(IntegrationException e) {
            if(e.kind()==IntegrationException.Kind.NOT_FOUND) throw new PublicShippingException("TRACKING_NOT_FOUND",404);
            throw new PublicShippingException("SHIPPING_UNAVAILABLE",503);
        }
    }
}
