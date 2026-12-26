package com.dcpost.customer.integration;

import com.dcpost.customer.integration.pricing.PricingHttpAdapter;
import com.dcpost.customer.integration.pricing.dto.FeeRequest;
import com.dcpost.customer.integration.common.IntegrationException;
import com.dcpost.customer.integration.warehouse.WarehouseHttpAdapter;
import com.dcpost.customer.integration.shipping.ShippingHttpAdapter;
import com.dcpost.customer.integration.shipping.dto.*;
import com.sun.net.httpserver.HttpServer;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.*;
import org.junit.jupiter.api.*;
import static org.assertj.core.api.Assertions.*;

class DevelopmentAdapterTest {
    private HttpServer server;
    private String baseUrl;
    private final Instant now = Instant.parse("2026-11-24T00:00:00Z");
    private final Clock clock = Clock.fixed(now, ZoneOffset.UTC);

    @BeforeEach
    void start() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.start();
        baseUrl = "http://127.0.0.1:" + server.getAddress().getPort();
    }

    @AfterEach
    void stop() { server.stop(0); }

    private void respond(String path, int status, String body) {
        server.createContext(path, exchange -> {
            exchange.getRequestBody().readAllBytes();
            byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, bytes.length);
            try (var output = exchange.getResponseBody()) { output.write(bytes); }
        });
    }

    private PricingHttpAdapter pricing() {
        return new PricingHttpAdapter(baseUrl, Duration.ofMillis(200), Duration.ofMillis(200), clock);
    }

    private FeeRequest feeRequest() {
        return new FeeRequest("Origin", "Destination", BigDecimal.ONE,
                BigDecimal.TEN, BigDecimal.TEN, BigDecimal.TEN);
    }

    /** Maps a real HTTP quote using exact VND and the local receipt time. */
    @Test
    void Test_quote_001() {
        respond("/dev/pricing/quote", 200, "{\"amount\":25000,\"currency\":\"VND\"}");
        var quote = pricing().quote(feeRequest());
        assertThat(quote).isNotNull();
        assertThat(quote.amount()).isEqualByComparingTo("25000");
        assertThat(quote.currency()).isEqualTo("VND");
        assertThat(quote.receivedAt()).isEqualTo(now);
    }

    /** Rejects malformed JSON rather than using a fabricated fee. */
    @Test
    void Test_quote_002() {
        respond("/dev/pricing/quote", 200, "invalid");
        assertThatThrownBy(() -> pricing().quote(feeRequest()))
                .isInstanceOfSatisfying(IntegrationException.class,
                        error -> assertThat(error.kind()).isEqualTo(IntegrationException.Kind.INVALID_RESPONSE));
    }

    /** Rejects negative, fractional, nonnumeric, missing or foreign-currency fees. */
    @Test
    void Test_quote_003() {
        for (String body : new String[] {"{}", "{\"amount\":-1,\"currency\":\"VND\"}",
                "{\"amount\":1.5,\"currency\":\"VND\"}", "{\"amount\":\"oops\",\"currency\":\"VND\"}",
                "{\"amount\":1,\"currency\":\"USD\"}"}) {
            respond("/dev/pricing/quote", 200, body);
            assertThatThrownBy(() -> pricing().quote(feeRequest())).isInstanceOf(IntegrationException.class);
            server.removeContext("/dev/pricing/quote");
        }
    }

    /** Distinguishes authorization and availability errors without exposing the external body. */
    @Test
    void Test_quote_004() {
        for (int status : new int[] {401, 403, 503}) {
            respond("/dev/pricing/quote", status, "private upstream details");
            assertThatThrownBy(() -> pricing().quote(feeRequest()))
                    .isInstanceOfSatisfying(IntegrationException.class, error -> {
                        assertThat(error.kind()).isEqualTo(status == 503
                                ? IntegrationException.Kind.UNAVAILABLE : IntegrationException.Kind.UNAUTHORIZED);
                        assertThat(error.getMessage()).doesNotContain("private");
                    });
            server.removeContext("/dev/pricing/quote");
        }
    }

    /** A slow HTTP response produces a read timeout, with no automatic retry. */
    @Test
    void Test_quote_005() {
        var calls = new java.util.concurrent.atomic.AtomicInteger();
        server.createContext("/dev/pricing/quote", exchange -> {
            calls.incrementAndGet();
            try { Thread.sleep(600); } catch (InterruptedException error) { Thread.currentThread().interrupt(); }
            exchange.close();
        });
        assertThatThrownBy(() -> pricing().quote(feeRequest()))
                .isInstanceOfSatisfying(IntegrationException.class,
                        error -> assertThat(error.kind()).isEqualTo(IntegrationException.Kind.READ_TIMEOUT));
        assertThat(calls.get()).isEqualTo(1);
    }

    /** Tiny fractions must not disappear through floating-point JSON parsing. */
    @Test
    void Test_quote_006() {
        respond("/dev/pricing/quote", 200, "{\"amount\":25000.0000000000001,\"currency\":\"VND\"}");
        assertThatThrownBy(() -> pricing().quote(feeRequest()))
                .isInstanceOfSatisfying(IntegrationException.class,
                        error -> assertThat(error.kind()).isEqualTo(IntegrationException.Kind.INVALID_RESPONSE));
    }

    /** Integer-valued decimal JSON preserves every digit, even beyond double precision. */
    @Test
    void Test_quote_007() {
        respond("/dev/pricing/quote", 200, "{\"amount\":9007199254740993.0,\"currency\":\"VND\"}");
        assertThat(pricing().quote(feeRequest()).amount()).isEqualByComparingTo("9007199254740993");
    }

    private ShippingHttpAdapter shipping() {
        return new ShippingHttpAdapter(baseUrl, Duration.ofMillis(500), Duration.ofMillis(200), "warehouse-secret");
    }

    private ShipmentSubmission submission() {
        return new ShipmentSubmission("DC123", new ShipmentSubmission.Contact("Sender", "0900000000", "Origin"),
                new ShipmentSubmission.Contact("Recipient", "0911111111", "Destination"),
                new ShipmentSubmission.Parcel(BigDecimal.ONE, BigDecimal.TEN, BigDecimal.TEN, BigDecimal.TEN),
                "DROP_OFF", "101", null, java.util.List.of(
                        new ShipmentSubmission.Item("Book", "Books", 1, BigDecimal.TEN, null)),42L,"ONLINE");
    }

    private String envelope(String data) { return "{\"success\":true,\"data\":" + data + "}"; }

    @Test void mapsRealNumericDropOffDirectory() {
        respond("/api/v1/public/warehouses/drop-off", 200,
                envelope("[{\"warehouse_id\":101,\"warehouse_name\":\"Branch\",\"address\":\"Area A\"}]"));
        var locations = new WarehouseHttpAdapter(baseUrl, Duration.ofSeconds(1), Duration.ofSeconds(1)).getDropOffLocations();
        assertThat(locations).hasSize(1);
        assertThat(locations.getFirst().externalId()).isEqualTo("101");
        assertThat(locations.getFirst().name()).isEqualTo("Branch");
    }

    @Test void malformedDirectoryIsUnavailableInsteadOfEmpty() {
        respond("/api/v1/public/warehouses/drop-off", 200, envelope("[{\"warehouse_id\":\"opaque\"}]"));
        assertThatThrownBy(() -> new WarehouseHttpAdapter(baseUrl, Duration.ofSeconds(1), Duration.ofSeconds(1))
                .getDropOffLocations()).isInstanceOf(IntegrationException.class);
    }

    @Test void publicDropOffDirectoryPreservesWarehouseLocations() {
        respond("/api/v1/public/warehouses/drop-off", 200, envelope("""
                [{"warehouse_id":101,"warehouse_name":"Bưu cục","address":"Hà Nội",
                  "latitude":21.0285,"longitude":105.8542,"address_note":"Cổng số 2"}]
                """));
        var adapter = new WarehouseHttpAdapter(baseUrl, Duration.ofSeconds(1), Duration.ofSeconds(1));
        var directory = new com.dcpost.customer.publicapi.PublicShippingController(adapter, null).dropOff();
        com.fasterxml.jackson.databind.JsonNode json = new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(directory);
        assertThat(json.at("/items/0/latitude").asDouble()).isEqualTo(21.0285);
        assertThat(json.at("/items/0/longitude").asDouble()).isEqualTo(105.8542);
        assertThat(json.at("/items/0/addressNote").asText()).isEqualTo("Cổng số 2");
    }

    @Test void sendsRealSubmissionContractAndStableKey() throws Exception {
        var body = new java.util.concurrent.atomic.AtomicReference<String>();
        var key = new java.util.concurrent.atomic.AtomicReference<String>();
        server.createContext("/api/v1/internal/shipments/submissions", exchange -> {
            key.set(exchange.getRequestHeaders().getFirst("Idempotency-Key"));
            body.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            byte[] bytes = envelope("{\"status\":\"CONFIRMED\",\"tracking_code\":\"DC123\",\"request_key\":\"create-1\"}").getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, bytes.length);
            try (var out = exchange.getResponseBody()) { out.write(bytes); }
        });
        assertThat(shipping().submit(submission(), "create-1").outcome()).isEqualTo(OperationOutcome.CONFIRMED);
        assertThat(key.get()).isEqualTo("create-1");
        var json = new com.fasterxml.jackson.databind.ObjectMapper().readTree(body.get());
        assertThat(json.path("tracking_code").asText()).isEqualTo("DC123");
        assertThat(json.path("external_customer_id").asLong()).isEqualTo(42);
        assertThat(json.path("creation_channel").asText()).isEqualTo("ONLINE");
        assertThat(json.path("drop_off_warehouse_id").asInt()).isEqualTo(101);
        assertThat(json.path("sender_name").asText()).isEqualTo("Sender");
        assertThat(json.path("weight_kg").decimalValue()).isEqualByComparingTo(BigDecimal.ONE);
    }

    @Test void malformedMutationNeverAuthorizesResend() {
        respond("/api/v1/internal/shipments/submissions", 200, envelope("{}"));
        assertThatThrownBy(() -> shipping().submit(submission(), "create-1"))
                .isInstanceOfSatisfying(IntegrationException.class, e -> {
                    assertThat(e.kind()).isEqualTo(IntegrationException.Kind.UNKNOWN_OUTCOME);
                    assertThat(e.failureKind()).isEqualTo(IntegrationException.Kind.INVALID_RESPONSE);
                });
    }

    @Test void authoritativeLookupAllowsSafeResubmission() {
        respond("/api/v1/internal/shipments/submissions/DC123", 200,
                envelope("{\"status\":\"NOT_FOUND\",\"tracking_code\":\"DC123\"}"));
        assertThat(shipping().findSubmission("DC123").status()).isEqualTo(SubmissionLookup.Status.NOT_FOUND);
        assertThat(shipping().supportsSafeResubmission()).isTrue();
    }

    @Test void http404IsNotAuthoritativeAbsence() {
        respond("/api/v1/internal/shipments/submissions/DC123", 404, "{\"success\":false,\"error\":{\"code\":\"NOT_FOUND\"}}");
        assertThatThrownBy(() -> shipping().findSubmission("DC123")).isInstanceOf(IntegrationException.class);
    }

    @Test void cancellationAndLookupUseAgreedContract() {
        respond("/api/v1/internal/shipments/submissions/DC123/cancel", 200,
                envelope("{\"status\":\"CONFIRMED\",\"tracking_code\":\"DC123\",\"request_key\":\"cancel-1\"}"));
        respond("/api/v1/internal/shipments/submissions/DC123/cancellations/cancel-1", 200,
                envelope("{\"status\":\"CONFIRMED\",\"tracking_code\":\"DC123\",\"request_key\":\"cancel-1\"}"));
        assertThat(shipping().cancel("DC123", "cancel-1", "Changed plans").outcome()).isEqualTo(OperationOutcome.CONFIRMED);
        assertThat(shipping().findCancellation("DC123", "cancel-1").status()).isEqualTo(CancellationLookup.Status.CONFIRMED);
    }

    @Test void mapsSnakeCaseTrackingAndDropsPrivateUpstreamFields() {
        respond("/api/v1/internal/shipments/tracking/DC123", 200,
                envelope("{\"tracking_code\":\"DC123\",\"current_status\":\"IN_TRANSIT\",\"updated_at\":\"2026-11-24T00:00:00Z\","
                + "\"events\":[{\"status_code\":\"CREATED\",\"occurred_at\":\"2026-11-24T00:00:00Z\",\"area\":\"District\"}],"
                + "\"private_details\":{\"recipient_name\":\"Private\",\"recipient_phone\":\"0900000000\"}}"));
        var tracking = shipping().getTracking("DC123");
        assertThat(tracking.sourceStatus()).isEqualTo("IN_TRANSIT");
        assertThat(tracking.publicEvents()).hasSize(1);
        assertThat(tracking.privateDetails()).isNull();
    }

    @Test void warehouseNotCancellableRemainsRejectedOnCommandAndLookup() {
        var response = envelope("{\"status\":\"REJECTED\",\"tracking_code\":\"DC123\","
                + "\"request_key\":\"cancel-1\",\"reason\":\"SHIPMENT_NOT_CANCELLABLE\"}");
        var path = "/api/v1/internal/shipments/submissions/DC123";
        respond(path + "/cancel", 200, response);
        respond(path + "/cancellations/cancel-1", 200, response);

        assertThat(shipping().cancel("DC123", "cancel-1", "Changed plans").outcome()).isEqualTo(OperationOutcome.REJECTED);
        assertThat(shipping().findCancellation("DC123", "cancel-1").status()).isEqualTo(CancellationLookup.Status.REJECTED);
    }
    @Test void sendsApiKeyToInternalEndpoints() {
        var key = new java.util.concurrent.atomic.AtomicReference<String>();
        server.createContext("/api/v1/internal/shipments/tracking/DC123", exchange -> {
            key.set(exchange.getRequestHeaders().getFirst("X-API-Key"));
            byte[] bytes=envelope("{\"tracking_code\":\"DC123\",\"current_status\":\"CREATED\",\"updated_at\":\"2026-11-24T00:00:00Z\",\"events\":[]}").getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type","application/json"); exchange.sendResponseHeaders(200,bytes.length); try(var out=exchange.getResponseBody()){out.write(bytes);}
        });
        shipping().getTracking("DC123"); assertThat(key.get()).isEqualTo("warehouse-secret");
    }
    @Test void mapsCustomerSummaryForOwnerAndWindow() {
        respond("/api/v1/internal/customers/42/shipments/summary",200,envelope(
                "{\"customer_id\":42,\"from\":\"2026-11-24T00:00:00Z\",\"before\":\"2026-12-01T00:00:00Z\","
                + "\"total\":4,\"created\":1,\"in_transit\":1,\"delivered\":1,\"failed\":0,\"cancelled\":1}"));
        var metrics=shipping().getCustomerSummary(42,Instant.parse("2026-11-24T00:00:00Z"),Instant.parse("2026-12-01T00:00:00Z"));
        assertThat(metrics.total()).isEqualTo(4); assertThat(metrics.delivered()).isEqualTo(1);
    }


    @Test void trackingWithoutWarehouseAreaRemainsAvailable() {
        respond("/api/v1/public/shipments/tracking/DC123",200,envelope(
            "{\"tracking_code\":\"DC123\",\"current_status\":\"CREATED\",\"updated_at\":\"2026-12-01T00:00:00Z\","
            + "\"events\":[{\"status_code\":\"CREATED\",\"occurred_at\":\"2026-12-01T00:00:00Z\",\"area\":\"\"}]}"));
        assertThat(shipping().getPublicTracking("DC123").publicEvents().getFirst().area()).isEmpty();
    }

    @Test void refusesOnlineSubmissionWithoutOwnerBeforeSending() {
        var original=submission();
        var missingOwner=new ShipmentSubmission(original.trackingCode(),original.sender(),original.recipient(),original.parcel(),
            original.pickupMethod(),original.dropOffLocationId(),original.note(),original.items(),null,"ONLINE");
        respond("/api/v1/internal/shipments/submissions",200,envelope("{\"status\":\"CONFIRMED\",\"tracking_code\":\"DC123\",\"request_key\":\"create-1\"}"));
        assertThat(shipping().submit(missingOwner,"create-1").outcome()).isEqualTo(OperationOutcome.REJECTED);
    }
    @Test void allowsCounterWithHonestNullOwner() {
        var original=submission();
        var counter=new ShipmentSubmission(original.trackingCode(),original.sender(),original.recipient(),original.parcel(),
            original.pickupMethod(),original.dropOffLocationId(),original.note(),original.items(),null,"COUNTER");
        var body=new java.util.concurrent.atomic.AtomicReference<String>();
        server.createContext("/api/v1/internal/shipments/submissions",exchange->{
            body.set(new String(exchange.getRequestBody().readAllBytes(),StandardCharsets.UTF_8));
            byte[] bytes=envelope("{\"status\":\"CONFIRMED\",\"tracking_code\":\"DC123\",\"request_key\":\"counter-1\"}").getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type","application/json");exchange.sendResponseHeaders(200,bytes.length);
            try(var out=exchange.getResponseBody()){out.write(bytes);}
        });
        assertThat(shipping().submit(counter,"counter-1").outcome()).isEqualTo(OperationOutcome.CONFIRMED);
        assertThat(body.get()).contains("\"external_customer_id\":null").contains("\"creation_channel\":\"COUNTER\"");
    }
    @Test void publicTrackingNeverForwardsApiKey() {
        var key=new java.util.concurrent.atomic.AtomicReference<String>();
        server.createContext("/api/v1/public/shipments/tracking/DC123",exchange->{
            key.set(exchange.getRequestHeaders().getFirst("X-API-Key"));
            byte[] bytes=envelope("{\"tracking_code\":\"DC123\",\"current_status\":\"CREATED\",\"updated_at\":\"2026-12-01T00:00:00Z\",\"events\":[]}").getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type","application/json");exchange.sendResponseHeaders(200,bytes.length);
            try(var out=exchange.getResponseBody()){out.write(bytes);}
        });
        shipping().getPublicTracking("DC123");assertThat(key.get()).isNull();
    }
}
