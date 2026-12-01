package com.dcpost.customer.integration.shipping.dto;

/** Customer integration capability; mapping requires an authoritative external contract. */
public record CancellationLookup(Status status) {
    public enum Status { CONFIRMED, REJECTED, UNKNOWN, UNSUPPORTED }
}
