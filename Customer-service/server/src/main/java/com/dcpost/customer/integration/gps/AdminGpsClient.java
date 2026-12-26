package com.dcpost.customer.integration.gps;
import com.dcpost.customer.shipment.dto.ShipmentGpsResponse;
public interface AdminGpsClient { ShipmentGpsResponse get(String trackingCode,long customerId); }
