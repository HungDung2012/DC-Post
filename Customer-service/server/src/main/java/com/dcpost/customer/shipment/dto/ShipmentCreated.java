package com.dcpost.customer.shipment.dto;

import com.dcpost.customer.shipment.entity.Shipment;
import com.dcpost.customer.shipment.model.*;
import java.math.BigDecimal;

public record ShipmentCreated(Long shipmentId, String trackingCode, BigDecimal shippingFee,
        PaymentMethod paymentMethod, SyncStatus syncStatus, ShippingPayer shippingPayer,
        BigDecimal codAmount, BigDecimal recipientCollectAmount) {
    public ShipmentCreated(Long shipmentId, String trackingCode, BigDecimal shippingFee,
            PaymentMethod paymentMethod, SyncStatus syncStatus) {
        this(shipmentId, trackingCode, shippingFee, paymentMethod, syncStatus, ShippingPayer.SENDER,
                BigDecimal.ZERO, BigDecimal.ZERO);
    }

    public static ShipmentCreated from(Shipment shipment) {
        return new ShipmentCreated(shipment.getId(), shipment.getTrackingCode(), shipment.getShippingFee(),
                shipment.getPaymentMethod(), shipment.getSyncStatus(), shipment.getShippingPayer(),
                shipment.getCodAmount(), shipment.getRecipientCollectAmount());
    }
}
