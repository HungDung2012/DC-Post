package com.dcpost.customer.integration.gps;

import com.dcpost.customer.integration.common.IntegrationException;
import com.dcpost.customer.shipment.dto.ShipmentGpsResponse;
import com.fasterxml.jackson.databind.*;
import java.net.*;
import java.net.http.*;
import java.time.*;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.util.UriUtils;
import java.nio.charset.StandardCharsets;
import static com.dcpost.customer.integration.common.IntegrationException.Kind.*;

/** Separate Admin transport: never forwards browser credentials, never follows redirects. */
@Component
public final class AdminGpsHttpClient implements AdminGpsClient {
    private static final Set<String> STATUSES=Set.of("CREATED","IN_TRANSIT","OUT_FOR_DELIVERY","DELIVERED","DELIVERY_FAILED","RETURNED","CANCELLED");
    private static final Set<String> TERMINAL=Set.of("DELIVERED","RETURNED","CANCELLED");
    private static final Set<String> STATES=Set.of("AVAILABLE","NOT_ASSIGNED","NOT_IN_TRANSIT","NO_LOCATION","COMPLETED");
    private final String baseUrl,key;
    private final Clock clock;
    private final ObjectMapper mapper=new ObjectMapper().enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS).enable(com.fasterxml.jackson.core.JsonParser.Feature.STRICT_DUPLICATE_DETECTION);
    private final HttpClient http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).followRedirects(HttpClient.Redirect.NEVER).build();
    public AdminGpsHttpClient(@Value("${ADMIN_GPS_BASE_URL:http://localhost:8080}") String baseUrl,@Value("${ADMIN_GPS_API_KEY:}") String key,Clock clock) {
        this.baseUrl=baseUrl;this.key=key;this.clock=clock;
    }
    @Override public ShipmentGpsResponse get(String code,long customerId) {
        if(key==null || key.isBlank()) throw new IntegrationException(UNAUTHORIZED,false);
        try {
            URI base=URI.create(baseUrl);
            if(!Set.of("http","https").contains(base.getScheme()) || base.getHost()==null || base.getRawUserInfo()!=null || base.getRawQuery()!=null || base.getRawFragment()!=null) throw invalid();
            var uri=URI.create(baseUrl.replaceAll("/$","")+"/api/v1/internal/shipments/"+UriUtils.encodePathSegment(code,StandardCharsets.UTF_8)+"/location?customer_id="+customerId);
            var request=HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(10)).header("X-API-Key",key).header("Accept","application/json").GET().build();
            var response=http.send(request,info -> new LimitedBody());
            if(response.statusCode()!=200) throw new IntegrationException(UNAVAILABLE,false);
            if(response.body().length>65536) throw invalid();
            return validate(mapper.readTree(response.body()),code,customerId);
        } catch(IntegrationException e) {throw e;} catch(InterruptedException e) {Thread.currentThread().interrupt();throw new IntegrationException(UNAVAILABLE,false);} catch(Exception e) {throw new IntegrationException(UNAVAILABLE,false);}
    }
    private ShipmentGpsResponse validate(JsonNode node,String code,long owner) {
        if(node==null || !node.isObject() || !code.equals(text(node,"tracking_code")) || !node.path("external_customer_id").isIntegralNumber() || !node.path("external_customer_id").canConvertToLong() || node.path("external_customer_id").longValue()!=owner) throw invalid();
        String status=text(node,"current_status"),state=text(node,"availability");
        if(!STATUSES.contains(status)||!STATES.contains(state)) throw invalid();
        boolean terminal=TERMINAL.contains(status),moving=status.equals("IN_TRANSIT")||status.equals("OUT_FOR_DELIVERY");
        if(terminal!=state.equals("COMPLETED")) throw invalid();
        if(!node.has("location")) throw invalid();
        var location=node.get("location");
        if(!state.equals("AVAILABLE")) {
            if(!location.isNull() || (state.equals("NOT_IN_TRANSIT") && moving) || ((state.equals("NO_LOCATION") || state.equals("NOT_ASSIGNED")) && !moving)) throw invalid();
            return new ShipmentGpsResponse(state,status,null);
        }
        if(!moving||!location.isObject()) throw invalid();
        double latitude=number(location,"latitude"),longitude=number(location,"longitude");
        if(Math.abs(latitude)>90 || Math.abs(longitude)>180 || !location.has("accuracy_m")) throw invalid();
        Double accuracy=location.get("accuracy_m").isNull()?null:number(location,"accuracy_m");
        if(accuracy!=null&&accuracy<0) throw invalid();
        Instant recorded=time(location,"recorded_at"),received=time(location,"received_at");
        Instant future=clock.instant().plusSeconds(60);
        if(recorded.isAfter(future)||received.isAfter(future)||recorded.isAfter(received)) throw invalid();
        return new ShipmentGpsResponse(state,status,new ShipmentGpsResponse.Location(latitude,longitude,accuracy,recorded,received));
    }
    /** Enforce the cap while receiving, rather than after allocating an untrusted body. */
    private static final class LimitedBody implements HttpResponse.BodySubscriber<byte[]> {
        private final HttpResponse.BodySubscriber<byte[]> delegate=HttpResponse.BodySubscribers.ofByteArray();
        private java.util.concurrent.Flow.Subscription subscription;
        private long bytes;
        private boolean failed;
        @Override public java.util.concurrent.CompletionStage<byte[]> getBody(){return delegate.getBody();}
        @Override public void onSubscribe(java.util.concurrent.Flow.Subscription value){subscription=value;delegate.onSubscribe(value);}
        @Override public void onNext(java.util.List<java.nio.ByteBuffer> items){
            if(failed)return;
            for(var item:items)bytes+=item.remaining();
            if(bytes>65536){failed=true;subscription.cancel();delegate.onError(new java.io.IOException("GPS response too large"));}
            else delegate.onNext(items);
        }
        @Override public void onError(Throwable error){if(!failed){failed=true;delegate.onError(error);}}
        @Override public void onComplete(){if(!failed)delegate.onComplete();}
    }
    private static String text(JsonNode n,String field) {if(!n.path(field).isTextual()||n.path(field).textValue().isBlank())throw invalid();return n.path(field).textValue();}
    private static double number(JsonNode n,String field) {if(!n.path(field).isNumber()||!Double.isFinite(n.path(field).doubleValue()))throw invalid();return n.path(field).doubleValue();}
    private static Instant time(JsonNode n,String field) {try{return Instant.parse(text(n,field));}catch(Exception e){throw invalid();}}
    private static IntegrationException invalid() {return new IntegrationException(INVALID_RESPONSE,false);}
}
