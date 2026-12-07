package com.dcpost.customer.integration.shipping;
import com.dcpost.customer.integration.shipping.dto.*;
public interface ShippingClient {
    /** True only after verifying authoritative NOT_FOUND and receiver deduplication of the stable key, including late in-flight requests. */
    default boolean supportsSafeResubmission() { return false; }
    SubmissionResult submit(ShipmentSubmission submission, String requestKey);
    SubmissionLookup findSubmission(String trackingCode);
    CancellationResult cancel(String trackingCode, String requestKey, String reason);
    /** Never infer cancellation from a submission lookup. */
    default CancellationLookup findCancellation(String trackingCode,String requestKey) {
        return new CancellationLookup(CancellationLookup.Status.UNSUPPORTED);
    }
    ShipmentTracking getTracking(String trackingCode);
    default ShipmentTracking getPublicTracking(String trackingCode) {
        throw new com.dcpost.customer.integration.common.IntegrationException(
                com.dcpost.customer.integration.common.IntegrationException.Kind.UNAVAILABLE,false);
    }
    default ShippingMetrics getCustomerSummary(long customerId,java.time.Instant from,java.time.Instant before) {
        throw new com.dcpost.customer.integration.common.IntegrationException(
                com.dcpost.customer.integration.common.IntegrationException.Kind.UNAVAILABLE,false);
    }
}
