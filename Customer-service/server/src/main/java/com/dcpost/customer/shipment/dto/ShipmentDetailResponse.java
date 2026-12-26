package com.dcpost.customer.shipment.dto;

import com.dcpost.customer.shipment.entity.Shipment;
import com.dcpost.customer.shipment.model.*;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record ShipmentDetailResponse(Snapshot shipment, Tracking tracking) {
    public record Contact(String name, String phone, String address,
            @JsonInclude(JsonInclude.Include.NON_NULL) BigDecimal latitude,
            @JsonInclude(JsonInclude.Include.NON_NULL) BigDecimal longitude,
            @JsonInclude(JsonInclude.Include.NON_NULL) String addressNote) {
        public Contact(String name, String phone, String address) {
            this(name, phone, address, null, null, null);
        }
    }
    public record Parcel(BigDecimal weightKg, BigDecimal lengthCm, BigDecimal widthCm, BigDecimal heightCm) {}
    public record Item(Long itemId, String name, String category, int quantity, BigDecimal declaredValue, String note) {}
    public record Snapshot(Long shipmentId, String trackingCode, Contact sender, Contact recipient, Parcel parcel,
            List<Item> items, BigDecimal shippingFee, PaymentMethod paymentMethod, PickupMethod pickupMethod,
            Integer dropOffWarehouseId, CreationChannel creationChannel, String note, Instant createdAt,
            SyncStatus syncStatus, CancellationStatus cancellationStatus, String cancelReason, Instant cancelledAt,
            ShippingPayer shippingPayer, BigDecimal codAmount, BigDecimal recipientCollectAmount) {
        public Snapshot { items = List.copyOf(items); }
        public Snapshot(Long shipmentId, String trackingCode, Contact sender, Contact recipient, Parcel parcel,
                List<Item> items, BigDecimal shippingFee, PaymentMethod paymentMethod, PickupMethod pickupMethod,
                Integer dropOffWarehouseId, CreationChannel creationChannel, String note, Instant createdAt,
                SyncStatus syncStatus, CancellationStatus cancellationStatus, String cancelReason, Instant cancelledAt) {
            this(shipmentId, trackingCode, sender, recipient, parcel, items, shippingFee, paymentMethod,
                    pickupMethod, dropOffWarehouseId, creationChannel, note, createdAt, syncStatus,
                    cancellationStatus, cancelReason, cancelledAt, ShippingPayer.SENDER, BigDecimal.ZERO, BigDecimal.ZERO);
        }
        public static Snapshot from(Shipment shipment) {
            return new Snapshot(shipment.getId(), shipment.getTrackingCode(),
                    new Contact(shipment.getSenderName(), shipment.getSenderPhone(), shipment.getSenderAddress(),
                            shipment.getSenderLat(), shipment.getSenderLng(), shipment.getSenderAddressNote()),
                    new Contact(shipment.getRecipientName(), shipment.getRecipientPhone(), shipment.getRecipientAddress(),
                            shipment.getRecipientLat(), shipment.getRecipientLng(), shipment.getRecipientAddressNote()),
                    new Parcel(shipment.getWeight(), shipment.getLength(), shipment.getWidth(), shipment.getHeight()),
                    shipment.getItems().stream().map(item -> new Item(item.getId(), item.getName(), item.getCategory(),
                            item.getQuantity(), item.getDeclaredValue(), item.getNote())).toList(),
                    shipment.getShippingFee(), shipment.getPaymentMethod(), shipment.getPickupMethod(),
                    shipment.getDropOffWarehouseId(), shipment.getCreationChannel(), shipment.getNote(), shipment.getCreatedAt(),
                    shipment.getSyncStatus(), shipment.getCancellationStatus(), shipment.getCancelReason(), shipment.getCancelledAt(),
                    shipment.getShippingPayer(), shipment.getCodAmount(), shipment.getRecipientCollectAmount());
        }
    }
    public enum Availability { NOT_READY, AVAILABLE, UNAVAILABLE }
    public record TrackingEvent(String sourceStatus, Instant occurredAt, String area) {}
    public record Tracking(Availability availability, String sourceStatus, Instant updatedAt,
            List<TrackingEvent> events, String errorCode) {
        public Tracking { events = List.copyOf(events); }
    }
}
