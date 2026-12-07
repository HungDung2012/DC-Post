package com.dcpost.customer.integration.warehouse;

import com.dcpost.customer.integration.common.*;
import com.dcpost.customer.integration.warehouse.dto.DropOffLocation;
import java.time.Duration;
import java.util.*;

public class WarehouseHttpAdapter implements WarehouseClient {
    private final WarehouseHttpTransport transport;
    public WarehouseHttpAdapter(String baseUrl, Duration connectTimeout, Duration readTimeout) {
        transport = new WarehouseHttpTransport(baseUrl, connectTimeout, readTimeout, null);
    }
    @Override public List<DropOffLocation> getDropOffLocations() {
        var response = transport.get("/api/v1/public/warehouses/drop-off");
        if (!response.isArray()) throw new IntegrationException(IntegrationException.Kind.INVALID_RESPONSE, false);
        var locations = new ArrayList<DropOffLocation>();
        var ids = new HashSet<Integer>();
        for (var location : response) {
            var id = location.path("warehouse_id");
            if (!id.isIntegralNumber() || !id.canConvertToInt() || id.intValue() <= 0 || !ids.add(id.intValue()))
                throw new IntegrationException(IntegrationException.Kind.INVALID_RESPONSE, false);
            locations.add(new DropOffLocation(Integer.toString(id.intValue()),
                    WarehouseHttpTransport.requiredText(location, "warehouse_name", false),
                    WarehouseHttpTransport.requiredText(location, "address", false)));
        }
        return List.copyOf(locations);
    }
}
