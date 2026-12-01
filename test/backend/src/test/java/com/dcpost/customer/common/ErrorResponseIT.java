package com.dcpost.customer.common;

import com.dcpost.customer.auth.dto.AuthSession;
import com.dcpost.customer.auth.dto.RegisterRequest;
import com.dcpost.customer.auth.service.AuthService;
import com.dcpost.customer.auth.service.RegistrationService;
import com.dcpost.customer.integration.common.IntegrationException;
import com.dcpost.customer.integration.pricing.PricingClient;
import com.dcpost.customer.integration.pricing.dto.FeeQuote;
import com.dcpost.customer.user.repository.UserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "customer.internal.services.counter.api-key=error-counter-key",
        "customer.internal.services.cashier.api-key=error-cashier-key"})
@AutoConfigureMockMvc(print = org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint.NONE)
@ActiveProfiles("test")
class ErrorResponseIT {
    private static final String SENTINEL = "PRIVATE_INPUT_SENTINEL";
    private static final String BODY = """
            {"sender":{"name":"Sender","phone":"0911111111","address":"Origin"},
             "recipient":{"name":"Receiver","phone":"0922222222","address":"Destination"},
             "parcel":{"weightKg":1,"lengthCm":10,"widthCm":10,"heightCm":10},
             "items":[{"name":"Book","category":"Books","quantity":1,"declaredValue":1000}],
             "pickupMethod":"HOME_PICKUP","paymentMethod":"CASH","confirmedFee":25000}
            """;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired RegistrationService registration;
    @Autowired AuthService auth;
    @Autowired UserRepository users;
    @Autowired JdbcTemplate jdbc;
    @MockitoBean PricingClient pricing;
    AuthSession session;

    @BeforeEach void setup() {
        String email = UUID.randomUUID() + "@example.invalid";
        registration.register(new RegisterRequest("API contract", email,
                "0" + String.format("%010d", ThreadLocalRandom.current().nextLong(10000000000L)), "safe-password"));
        session = auth.login(email, "safe-password");
        when(pricing.quote(any())).thenReturn(new FeeQuote(new BigDecimal("25000"), "VND", Instant.now()));
    }

    @AfterEach void cleanup() {
        jdbc.update("DELETE i FROM shipment_items i JOIN shipments s ON i.shipment_id=s.shipment_id WHERE s.customer_id=?", session.account().id());
        jdbc.update("DELETE FROM shipments WHERE customer_id=?", session.account().id());
        users.deleteById(session.account().id());
    }

    String bearer() { return "Bearer " + session.accessToken(); }

    ResultActions create(String key, String body) throws Exception {
        return mvc.perform(post("/api/v1/customer/shipments").header("Authorization", bearer())
                .header("Idempotency-Key", key).contentType(MediaType.APPLICATION_JSON).content(body));
    }

    JsonNode problem(ResultActions action, int statusCode, String code) throws Exception {
        var response = action.andExpect(status().is(statusCode))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)).andReturn().getResponse();
        var body = json.readTree(response.getContentAsByteArray());
        assertThat(body.path("status").asInt()).isEqualTo(statusCode);
        assertThat(body.path("code").asText()).isEqualTo(code);
        assertThat(body.path("title").asText()).isNotBlank();
        assertThat(body.path("detail").asText()).isNotBlank();
        assertThat(body.path("type").asText()).isEqualTo("about:blank");
        assertThat(body.path("correlationId").asText()).isEqualTo(response.getHeader("X-Correlation-ID")).isNotBlank();
        assertThat(response.getContentAsString()).doesNotContain(SENTINEL, "java.lang", "SELECT ", "stackTrace", session.accessToken());
        assertThat(body.has("errors")).isFalse();
        return body;
    }

    /** Nested validation returns canonical fieldErrors without reflecting rejected input. */
    @Test void Test_validation_001() throws Exception {
        var body = problem(create(UUID.randomUUID().toString(), BODY.replace("\"quantity\":1", "\"quantity\":0")), 400, "VALIDATION_ERROR");
        assertThat(body.path("fieldErrors").has("items[0].quantity")).isTrue();
        verifyNoInteractions(pricing);
    }

    /** Binding failures, malformed JSON and missing headers share a sanitized client error contract. */
    @Test void Test_badRequest_001() throws Exception {
        for (var query : List.of("page", "paymentMethod", "createdFrom"))
            problem(mvc.perform(get("/api/v1/customer/shipments").header("Authorization", bearer()).param(query, SENTINEL)),
                    400, "INVALID_REQUEST");
        problem(create("broken-json", "{\"sender\":\"" + SENTINEL + "\""), 400, "INVALID_REQUEST");
        problem(mvc.perform(post("/api/v1/customer/shipments").header("Authorization", bearer())
                .contentType(MediaType.APPLICATION_JSON).content(BODY)), 400, "INVALID_REQUEST");
        verifyNoInteractions(pricing);
    }

    /** Unauthenticated customer requests use the same Problem Details envelope as MVC errors. */
    @Test void Test_authentication_001() throws Exception {
        problem(mvc.perform(get("/api/v1/customer/shipments")), 401, "UNAUTHENTICATED");
    }

    /** A valid service key lacking the counter permission is forbidden before parsing its payload. */
    @Test void Test_permission_001() throws Exception {
        problem(mvc.perform(post("/api/v1/internal/shipments").header("X-API-Key", "error-cashier-key")
                .contentType(MediaType.APPLICATION_JSON).content("{}")), 403, "FORBIDDEN");
        verifyNoInteractions(pricing);
    }

    /** A missing private shipment is a safe 404, without repository details. */
    @Test void Test_notFound_001() throws Exception {
        problem(mvc.perform(get("/api/v1/customer/shipments/" + Long.MAX_VALUE).header("Authorization", bearer())),
                404, "SHIPMENT_NOT_FOUND");
    }

    /** Fee changes expose only the newly verified fee, and key conflicts retain their distinct code. */
    @Test void Test_conflict_001() throws Exception {
        when(pricing.quote(any())).thenReturn(new FeeQuote(new BigDecimal("26000"), "VND", Instant.now()));
        assertThat(problem(create("fee", BODY), 409, "FEE_CHANGED").path("currentFee").decimalValue()).isEqualByComparingTo("26000");
        when(pricing.quote(any())).thenReturn(new FeeQuote(new BigDecimal("25000"), "VND", Instant.now()));
        create("same-key", BODY).andExpect(status().isCreated());
        problem(create("same-key", BODY.replace("Receiver", "Changed")), 409, "IDEMPOTENCY_CONFLICT");
    }

    /** The actual auth rate limiter emits a correlated 429 and a usable Retry-After header. */
    @Test void Test_rateLimit_001() throws Exception {
        var csrf = mvc.perform(get("/api/v1/auth/csrf")).andExpect(status().isOk()).andReturn().getResponse();
        String token = json.readTree(csrf.getContentAsByteArray()).path("token").asText();
        for (int index = 0; index < 20; index++)
            mvc.perform(post("/api/v1/auth/login").with(request -> { request.setRemoteAddr("192.0.2.217"); return request; })
                    .header("Origin", "http://localhost:5173").header("X-XSRF-TOKEN", token).cookie(csrf.getCookies())
                    .contentType(MediaType.APPLICATION_JSON).content("{}" )).andExpect(status().isBadRequest());
        var limited = mvc.perform(post("/api/v1/auth/login").with(request -> { request.setRemoteAddr("192.0.2.217"); return request; })
                .header("Origin", "http://localhost:5173").header("X-XSRF-TOKEN", token).cookie(csrf.getCookies())
                .contentType(MediaType.APPLICATION_JSON).content("{}"));
        problem(limited, 429, "RATE_LIMITED");
        limited.andExpect(header().exists("Retry-After"));
    }

    /** Dependency failure status and safe code never reveal the provider body or caller data. */
    @Test void Test_dependency_001() throws Exception {
        when(pricing.quote(any())).thenThrow(new IntegrationException(IntegrationException.Kind.UNAVAILABLE, false));
        problem(create("unavailable", BODY), 503, "EXTERNAL_UNAVAILABLE");
        doThrow(new IntegrationException(IntegrationException.Kind.INVALID_RESPONSE, false)).when(pricing).quote(any());
        problem(create("invalid-upstream", BODY), 502, "EXTERNAL_INVALID_RESPONSE");
    }

    /** Unexpected application failures are translated to a generic correlated 500, without exception text. */
    @Test void Test_unexpected_001() throws Exception {
        when(pricing.quote(any())).thenThrow(new IllegalStateException("SELECT password_hash " + SENTINEL));
        assertThatCode(() -> problem(create("unexpected", BODY), 500, "INTERNAL_ERROR")).doesNotThrowAnyException();
    }

    /** Unsupported methods and media types retain their HTTP semantics and safe error envelope. */
    @Test void Test_protocol_001() throws Exception {
        problem(mvc.perform(delete("/api/v1/customer/shipments/1").header("Authorization", bearer())), 405, "METHOD_NOT_ALLOWED");
        problem(mvc.perform(post("/api/v1/customer/shipments").header("Authorization", bearer()).header("Idempotency-Key", "media")
                .contentType(MediaType.TEXT_PLAIN).content(SENTINEL)), 415, "UNSUPPORTED_MEDIA_TYPE");
    }

    /** Successful pagination uses items and stable page metadata without the previous content alias. */
    @Test void Test_page_001() throws Exception {
        var created = create("page", BODY).andExpect(status().isCreated()).andReturn().getResponse();
        long id = json.readTree(created.getContentAsByteArray()).path("shipmentId").asLong();
        mvc.perform(get("/api/v1/customer/shipments").header("Authorization", bearer()))
                .andExpect(status().isOk()).andExpect(jsonPath("items[0].shipmentId").value(id))
                .andExpect(jsonPath("content").doesNotExist()).andExpect(jsonPath("page").value(0))
                .andExpect(jsonPath("size").value(20)).andExpect(jsonPath("totalElements").value(1))
                .andExpect(jsonPath("totalPages").value(1)).andExpect(jsonPath("capabilities.paymentMethodFilter").value(true));
    }

    /** OpenAPI publishes only implemented Customer-owned routes, with accurate security and DTO schemas. */
    @Test void Test_openApi_001() throws Exception {
        var result = mvc.perform(get("/v3/api-docs")).andReturn();
        var failure = result.getResolvedException();
        assertThat(result.getResponse().getStatus()).as("OpenAPI generation: %s", failure == null ? "no exception"
                : failure.getClass().getSimpleName() + " at " + failure.getStackTrace()[0]).isEqualTo(200);
        var response = result.getResponse();
        var spec = json.readTree(response.getContentAsByteArray());
        var paths = spec.path("paths");
        assertThat(paths.size()).isEqualTo(18);
        paths.fieldNames().forEachRemaining(path -> assertThat(path).startsWith("/api/v1/")
                .doesNotContain("pricing", "warehouse", "probe"));
        var payment = paths.path("/api/v1/customer/shipments/{id}/payments/vnpay").path("post");
        assertThat(payment.path("security").get(0).has("CustomerBearer")).isTrue();
        assertThat(payment.path("responses").has("200")).isTrue();
        for (String code : List.of("404", "409", "503"))
            assertThat(payment.path("responses").path(code).path("content").has("application/problem+json")).isTrue();
        var cash=paths.path("/api/v1/internal/shipments/{id}/cash-confirmations").path("post");
        var cancellation=paths.path("/api/v1/customer/shipments/{id}/cancellations").path("post");
        assertThat(cancellation.path("security").get(0).has("CustomerBearer")).isTrue();
        for(String code:List.of("400","401","403","404","409"))
            assertThat(cancellation.path("responses").path(code).path("content").has("application/problem+json")).as(code).isTrue();
        assertThat(cash.path("security").get(0).has("InternalApiKey")).isTrue();
        for(String code:List.of("400","401","403","404","409"))
            assertThat(cash.path("responses").path(code).path("content").has("application/problem+json")).as(code).isTrue();
        var history=paths.path("/api/v1/customer/payments").path("get");
        assertThat(history.path("security").get(0).has("CustomerBearer")).isTrue();
        assertThat(paths.path("/api/v1/customer/payments/{id}").path("get").path("responses").has("404")).isTrue();
        var ipn=paths.path("/api/v1/payments/vnpay/ipn").path("get");
        assertThat(ipn.path("security").isEmpty()).isTrue();
        assertThat(ipn.path("responses").path("200").path("content").has("application/json")).isTrue();
        assertThat(ipn.path("responses").has("401")).isFalse();
        assertThat(paths.path("/api/v1/payments/vnpay/return").path("get").path("responses").has("302")).isTrue();
        var list = paths.path("/api/v1/customer/shipments").path("get");
        assertThat(list.path("tags").get(0).asText()).isEqualTo("customer");
        assertThat(list.path("security").get(0).has("CustomerBearer")).isTrue();
        assertThat(paths.path("/api/v1/internal/shipments").path("post").path("security").get(0).has("InternalApiKey")).isTrue();
        assertThat(paths.path("/api/v1/auth/register").path("post").path("responses").has("201")).isTrue();
        assertThat(list.path("responses").path("401").path("content").has("application/problem+json")).isTrue();
        assertThat(spec.path("components").path("schemas").path("ShipmentListResponse").path("properties").has("items")).isTrue();
        assertThat(spec.path("components").path("schemas").path("ApiProblem").path("properties").has("fieldErrors")).isTrue();
        assertThat(spec.path("components").path("schemas").path("ApiProblem").path("properties")
                .path("fieldErrors").path("additionalProperties").path("type").asText()).isEqualTo("string");
        assertThat(response.getContentAsString()).doesNotContain("error-counter-key", "error-cashier-key", "authVersion");
        var configResponse = mvc.perform(get("/v3/api-docs/swagger-config")).andExpect(status().isOk()).andReturn().getResponse();
        var groups = json.readTree(configResponse.getContentAsByteArray()).path("urls");
        assertThat(groups.findValuesAsText("name")).containsExactlyInAnyOrder("auth", "customer", "internal", "public", "payments");
        for (String group : List.of("auth", "customer", "internal", "public", "payments")) {
            var groupResponse = mvc.perform(get("/v3/api-docs/" + group)).andExpect(status().isOk()).andReturn().getResponse();
            var groupSpec = json.readTree(groupResponse.getContentAsByteArray());
            var groupPaths = groupSpec.path("paths");
            assertThat(groupPaths.size()).isPositive();
            groupPaths.fieldNames().forEachRemaining(path -> assertThat(path).startsWith("/api/v1/" + group + "/"));
            assertThat(groupSpec.path("components").path("schemas").path("ApiProblem").path("properties")
                    .path("fieldErrors").path("additionalProperties").path("type").asText()).isEqualTo("string");
        }
    }
}
