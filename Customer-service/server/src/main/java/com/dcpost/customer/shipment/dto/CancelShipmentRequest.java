package com.dcpost.customer.shipment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CancelShipmentRequest(@NotBlank @Size(max=500) String reason) {}
