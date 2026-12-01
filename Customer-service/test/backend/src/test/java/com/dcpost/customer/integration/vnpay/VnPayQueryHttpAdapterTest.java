package com.dcpost.customer.integration.vnpay;

import com.dcpost.customer.integration.config.IntegrationProperties;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.*;
import static org.assertj.core.api.Assertions.*;

class VnPayQueryHttpAdapterTest {
    final ObjectMapper json = new ObjectMapper();
    HttpServer server;
    AtomicReference<String> body = new AtomicReference<>();
    AtomicReference<String> response = new AtomicReference<>();
    volatile boolean delay;
    JsonNode vectors;
    @BeforeEach void setup() throws Exception {
        vectors = json.readTree(getClass().getResourceAsStream("/vnpay/query-vectors.json"));
        response.set(vectors.get("success").toString());
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/query", exchange -> {
            body.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));
            if (delay) {
                try { Thread.sleep(1500); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            }
            byte[] bytes = response.get().getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, bytes.length);
            exchange.getResponseBody().write(bytes); exchange.close();
        });
        server.start();
    }
    @AfterEach void stop() { server.stop(0); }
    VnPayQueryHttpAdapter adapter() {
        return new VnPayQueryHttpAdapter(new VnPayProperties("TESTCODE", "query-fixture-public-key", null, null),
            new VnPayQueryProperties("http://127.0.0.1:"+server.getAddress().getPort()+"/query", "127.0.0.1"),
            new IntegrationProperties("http://127.0.0.1", "http://127.0.0.1", "http://127.0.0.1", Duration.ofSeconds(1), Duration.ofSeconds(1)),
            Clock.fixed(Instant.parse("2026-11-29T04:00:00Z"), ZoneOffset.UTC));
    }
    VnPayQueryClient.QueryRequest request() { return new VnPayQueryClient.QueryRequest("PAY123", "TESTCODE", "20261129100000", "123456"); }
    /** Test_query_001: actual HTTP query preserves original date and returns authenticated VND. */
    @Test void Test_query_001() throws Exception {
        var result = adapter().query(request());
        assertThat(result.amount()).isEqualByComparingTo("10000");
        assertThat(result.paidAt()).isEqualTo(Instant.parse("2026-11-29T03:30:00Z"));
        JsonNode sent = json.readTree(body.get());
        assertThat(sent.path("vnp_TransactionDate").asText()).isEqualTo("20261129100000");
        assertThat(sent.path("vnp_CreateDate").asText()).isEqualTo("20261129110000");
        assertThat(sent.path("vnp_RequestId").asText()).matches("[a-zA-Z0-9]{32}");
        assertThat(sent.path("vnp_TransactionNo").asText()).isEqualTo("123456");
        // Independent JCA oracle checks actual random request ID and exact PIPE order.
        String canonical = sent.path("vnp_RequestId").asText()
            + "|2.1.0|querydr|TESTCODE|PAY123|20261129100000|20261129110000|127.0.0.1|Query PAY123";
        var mac = javax.crypto.Mac.getInstance("HmacSHA512");
        mac.init(new javax.crypto.spec.SecretKeySpec("query-fixture-public-key".getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
        assertThat(sent.path("vnp_SecureHash").asText()).isEqualTo(java.util.HexFormat.of().formatHex(mac.doFinal(canonical.getBytes(StandardCharsets.UTF_8))));
    }
    /** Test_query_002: signed unresolved statuses retain provider codes. */
    @Test void Test_query_002() {
        for (String name : new String[]{"pending", "notfound", "processing", "refundtype"}) {
            response.set(vectors.get(name).toString());
            var result = adapter().query(request());
            assertThat(result.responseCode()).isEqualTo(vectors.get(name).path("vnp_ResponseCode").asText());
            assertThat(result.transactionStatus()).isEqualTo(vectors.get(name).path("vnp_TransactionStatus").asText());
        }
    }
    /** Test_query_003: malformed or mismatched signed results never escape as financial facts. */
    @Test void Test_query_003() {
        for (String name : new String[]{"wrongref", "wrongmerchant", "wrongcommand", "fractional", "wrongdate"}) {
            response.set(vectors.get(name).toString()); assertRejected();
        }
    }
    /** Test_query_004: duplicate keys, non-string values, bad signature and oversized input fail safely. */
    @Test void Test_query_004() {
        String valid = vectors.get("success").toString();
        for (String invalid : new String[]{valid.replace("1000000", "1000001"),
                valid.replace("\"vnp_Amount\":\"1000000\"", "\"vnp_Amount\":1000000"),
                "{\"vnp_Command\":\"querydr\","+valid.substring(1), "x".repeat(70000), "{}", "[]", valid+"{}"}) {
            response.set(invalid); assertRejected();
        }
    }
    /** Test_query_005: delayed provider body is bounded by configured read timeout. */
    @Test void Test_query_005() {
        delay = true;
        long start = System.nanoTime();
        assertRejected();
        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofMillis(1400));
    }
    /** Test_query_006: missing configuration permits construction but querying fails safely. */
    @Test void Test_query_006() {
        for (String target : new String[]{null, "http://localhost/query", "http://example.com/query", "https://user:pass@example.com/query", "https://example.com/query?secret=x"}) {
            var client = new VnPayQueryHttpAdapter(new VnPayProperties("TESTCODE", "query-fixture-public-key", null, null),
                new VnPayQueryProperties(target, null), new IntegrationProperties("http://127.0.0.1", "http://127.0.0.1", "http://127.0.0.1", Duration.ofSeconds(1), Duration.ofSeconds(1)), Clock.systemUTC());
            assertThatThrownBy(() -> client.query(request())).isInstanceOf(VnPayException.class).hasMessage("VNPAY_UNAVAILABLE").hasNoCause();
        }
    }
    void assertRejected() {
        assertThatThrownBy(() -> adapter().query(request())).isInstanceOf(VnPayException.class)
            .hasMessage("VNPAY_UNAVAILABLE").hasNoCause();
    }
}
