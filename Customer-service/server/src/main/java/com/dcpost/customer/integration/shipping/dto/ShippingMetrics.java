package com.dcpost.customer.integration.shipping.dto;
public record ShippingMetrics(long total,long created,long inTransit,long delivered,long failed,long cancelled) {}
