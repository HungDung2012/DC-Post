package com.dcpost.customer.shipment.dto;
import java.time.Instant;
/** Authenticated, shipment-scoped allowlist. Never includes owner or shipper identities. */
public record ShipmentGpsResponse(String availability, String sourceStatus, Location location) {
    public record Location(double latitude, double longitude, Double accuracyM, Instant recordedAt, Instant receivedAt) {}
}
