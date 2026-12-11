package com.dcpost.customer.integration.shipping;

import com.dcpost.customer.integration.common.*;
import com.dcpost.customer.integration.shipping.dto.*;
import com.fasterxml.jackson.databind.JsonNode;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import org.springframework.web.util.UriUtils;
import static com.dcpost.customer.integration.common.WarehouseHttpTransport.requiredText;
import static com.dcpost.customer.integration.common.IntegrationException.Kind.INVALID_RESPONSE;

public class ShippingHttpAdapter implements ShippingClient {
    private static final String SUBMISSIONS = "/api/v1/internal/shipments/submissions";
    private final WarehouseHttpTransport transport;
    public ShippingHttpAdapter(String baseUrl, Duration connectTimeout, Duration readTimeout) {
        this(baseUrl, connectTimeout, readTimeout, null);
    }
    public ShippingHttpAdapter(String baseUrl, Duration connectTimeout, Duration readTimeout, String apiKey) {
        transport = new WarehouseHttpTransport(baseUrl, connectTimeout, readTimeout, apiKey);
    }
    @Override public boolean supportsSafeResubmission() { return true; }
    @Override public SubmissionResult submit(ShipmentSubmission s, String key) {
        if ((!"ONLINE".equals(s.creationChannel()) && !"COUNTER".equals(s.creationChannel()))
                || (s.externalCustomerId()!=null && s.externalCustomerId()<=0)
                || ("ONLINE".equals(s.creationChannel()) && s.externalCustomerId()==null))
            return new SubmissionResult(OperationOutcome.REJECTED);
        var wire = new LinkedHashMap<String,Object>();
        wire.put("tracking_code", s.trackingCode());
        wire.put("external_customer_id", s.externalCustomerId());
        wire.put("creation_channel", s.creationChannel());
        wire.put("pickup_method", s.pickupMethod());
        try { wire.put("drop_off_warehouse_id", s.dropOffLocationId() == null ? null : Integer.valueOf(s.dropOffLocationId())); }
        catch (NumberFormatException error) { throw new IntegrationException(INVALID_RESPONSE, true); }
        wire.put("sender_name", s.sender().name()); wire.put("sender_phone", s.sender().phone()); wire.put("sender_address", s.sender().address());
        wire.put("recipient_name", s.recipient().name()); wire.put("recipient_phone", s.recipient().phone()); wire.put("recipient_address", s.recipient().address());
        wire.put("weight_kg", s.parcel().weightKg()); wire.put("length_cm", s.parcel().lengthCm());
        wire.put("width_cm", s.parcel().widthCm()); wire.put("height_cm", s.parcel().heightCm());
        wire.put("note", s.note());
        wire.put("items", s.items().stream().map(i -> {
            var item = new LinkedHashMap<String,Object>();
            item.put("name",i.name()); item.put("category",i.category()); item.put("quantity",i.quantity());
            item.put("declared_value",i.declaredValue()); item.put("note",i.note()); return item;
        }).toList());
        return new SubmissionResult(operation(transport.post(SUBMISSIONS, wire, key), s.trackingCode(), key, true));
    }
    @Override public SubmissionLookup findSubmission(String code) {
        var response = transport.get(SUBMISSIONS + "/" + segment(code));
        checkTracking(response,code,false);
        try { return new SubmissionLookup(SubmissionLookup.Status.valueOf(requiredText(response,"status",false))); }
        catch (IllegalArgumentException error) { throw new IntegrationException(INVALID_RESPONSE,false); }
    }
    @Override public CancellationResult cancel(String code,String key,String reason) {
        return new CancellationResult(operation(transport.post(SUBMISSIONS + "/" + segment(code) + "/cancel",
                Map.of("reason",reason),key),code,key,true));
    }
    @Override public CancellationLookup findCancellation(String code,String key) {
        var response = transport.get(SUBMISSIONS + "/" + segment(code) + "/cancellations/" + segment(key));
        checkTracking(response,code,false);
        if (!key.equals(requiredText(response,"request_key",false))) throw new IntegrationException(INVALID_RESPONSE,false);
        var status = requiredText(response,"status",false);
        if (status.equals("NOT_FOUND")) return new CancellationLookup(CancellationLookup.Status.UNKNOWN);
        try { return new CancellationLookup(CancellationLookup.Status.valueOf(status)); }
        catch (IllegalArgumentException error) { throw new IntegrationException(INVALID_RESPONSE,false); }
    }
    @Override public ShipmentTracking getTracking(String code) { return tracking("/api/v1/internal/shipments/tracking/",code); }
    @Override public ShipmentTracking getPublicTracking(String code) { return tracking("/api/v1/public/shipments/tracking/",code); }
    private ShipmentTracking tracking(String path,String code) {
        var response = transport.get(path + segment(code));
        checkTracking(response,code,false);
        try {
            var events = response.path("events");
            if (!events.isArray()) throw new IntegrationException(INVALID_RESPONSE,false);
            var publicEvents = new ArrayList<ShipmentTracking.PublicEvent>();
            for (var event : events) publicEvents.add(new ShipmentTracking.PublicEvent(requiredText(event,"status_code",false),
                    Instant.parse(requiredText(event,"occurred_at",false)),area(event)));
            return new ShipmentTracking(code,requiredText(response,"current_status",false),
                    Instant.parse(requiredText(response,"updated_at",false)),List.copyOf(publicEvents),null);
        } catch (DateTimeException error) { throw new IntegrationException(INVALID_RESPONSE,false); }
    }
    @Override public ShippingMetrics getCustomerSummary(long customerId,Instant from,Instant before) {
        var response = transport.get("/api/v1/internal/customers/" + customerId + "/shipments/summary?from="
                + segment(from.toString()) + "&before=" + segment(before.toString()));
        if (!response.path("customer_id").isIntegralNumber() || !response.path("customer_id").canConvertToLong()
                || response.path("customer_id").longValue()!=customerId
                || !sameInstant(from,response,"from")
                || !sameInstant(before,response,"before"))
            throw new IntegrationException(INVALID_RESPONSE,false);
        return new ShippingMetrics(count(response,"total"),count(response,"created"),count(response,"in_transit"),
                count(response,"delivered"),count(response,"failed"),count(response,"cancelled"));
    }
    private static String area(JsonNode event) {
        var value=event.get("area");
        if(value==null || !value.isTextual()) throw new IntegrationException(INVALID_RESPONSE,false);
        return value.textValue();
    }
    private static boolean sameInstant(Instant expected,JsonNode response,String field) {
        try { return expected.equals(Instant.parse(requiredText(response,field,false))); }
        catch(DateTimeException error){throw new IntegrationException(INVALID_RESPONSE,false);}
    }
    private static long count(JsonNode response,String key) {
        var value=response.path(key);
        if(!value.isIntegralNumber() || !value.canConvertToLong() || value.longValue()<0) throw new IntegrationException(INVALID_RESPONSE,false);
        return value.longValue();
    }
    private static OperationOutcome operation(JsonNode response,String code,String key,boolean mutation) {
        checkTracking(response,code,mutation);
        if (!key.equals(requiredText(response,"request_key",mutation))) throw new IntegrationException(INVALID_RESPONSE,mutation);
        try { return OperationOutcome.valueOf(requiredText(response,"status",mutation)); }
        catch (IllegalArgumentException error) { throw new IntegrationException(INVALID_RESPONSE,mutation); }
    }
    private static void checkTracking(JsonNode response,String code,boolean mutation) {
        if(!code.equals(requiredText(response,"tracking_code",mutation))) throw new IntegrationException(INVALID_RESPONSE,mutation);
    }
    private static String segment(String value) { return UriUtils.encodePathSegment(value,StandardCharsets.UTF_8); }
}
