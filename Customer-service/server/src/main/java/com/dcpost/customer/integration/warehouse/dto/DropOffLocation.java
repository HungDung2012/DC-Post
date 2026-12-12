package com.dcpost.customer.integration.warehouse.dto;
import java.math.BigDecimal;

public record DropOffLocation(String externalId, String name, String address, BigDecimal latitude,
        BigDecimal longitude, String addressNote) {
    public DropOffLocation(String externalId, String name, String address) {
        this(externalId, name, address, null, null, null);
    }
}
