package com.dcpost.customer.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.media.*;
import io.swagger.v3.oas.models.parameters.Parameter;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import java.util.ArrayList;
import java.util.List;
import org.springdoc.core.customizers.GlobalOpenApiCustomizer;
import org.springdoc.core.models.GroupedOpenApi;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConditionalOnProperty(name = "springdoc.api-docs.enabled", havingValue = "true", matchIfMissing = true)
public class OpenApiConfiguration {
    private static Schema<?> problemSchema() {
        var problem = new ObjectSchema()
                .addProperty("type", new StringSchema().example("about:blank"))
                .addProperty("title", new StringSchema())
                .addProperty("status", new IntegerSchema())
                .addProperty("detail", new StringSchema())
                .addProperty("instance", new StringSchema())
                .addProperty("code", new StringSchema())
                .addProperty("correlationId", new StringSchema().format("uuid"))
                .addProperty("fieldErrors", new MapSchema().additionalProperties(new StringSchema()))
                .addProperty("currentFee", new NumberSchema().description("Verified VND fee, only for FEE_CHANGED"));
        problem.setRequired(List.of("type", "title", "status", "detail", "code", "correlationId"));
        return problem;
    }

    @Bean
    OpenAPI customerOpenApi() {
        return new OpenAPI().info(new Info().title("DC Post Customer API").version("v1")
                .description("Implemented Customer-owned endpoints. External Go contracts and future payment/tracking APIs are not published here. See docs/customer-api.md."))
                .components(new Components()
                        .addSecuritySchemes("CustomerBearer", new SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT"))
                        .addSecuritySchemes("InternalApiKey", apiKey("X-API-Key", SecurityScheme.In.HEADER))
                        .addSecuritySchemes("XsrfHeader", apiKey("X-XSRF-TOKEN", SecurityScheme.In.HEADER))
                        .addSecuritySchemes("XsrfCookie", apiKey("XSRF-TOKEN", SecurityScheme.In.COOKIE))
                        .addSecuritySchemes("RefreshCookie", apiKey("refresh_token", SecurityScheme.In.COOKIE)));
    }

    @Bean GroupedOpenApi authApi() { return group("auth"); }
    @Bean GroupedOpenApi customerApi() { return group("customer"); }
    @Bean GroupedOpenApi internalApi() { return group("internal"); }
    @Bean GroupedOpenApi publicApi() { return group("public"); }
    @Bean GroupedOpenApi paymentsApi() { return group("payments"); }

    private static GroupedOpenApi group(String name) {
        return GroupedOpenApi.builder().group(name).pathsToMatch("/api/v1/" + name + "/**").build();
    }

    private static SecurityScheme apiKey(String name, SecurityScheme.In location) {
        return new SecurityScheme().type(SecurityScheme.Type.APIKEY).name(name).in(location);
    }

    @Bean
    GlobalOpenApiCustomizer customerOperationContract() {
        return api -> {
            // Register shared schemas with their response references after Springdoc clones/prunes the base model.
            api.getComponents().addSchemas("ApiProblem", problemSchema());
            api.getPaths().forEach((path, item) -> item.readOperationsMap().forEach((method, operation) -> {
                String group = path.split("/")[3];
                operation.setTags(List.of(group));
                var security = new SecurityRequirement();
                if (group.equals("customer") || path.endsWith("/logout")) security.addList("CustomerBearer");
                if (group.equals("internal")) security.addList("InternalApiKey");
                if (group.equals("auth") && method.name().equals("POST")) {
                    security.addList("XsrfHeader").addList("XsrfCookie");
                    operation.addParametersItem(new Parameter().name("Origin").in("header").required(true)
                            .description("An origin in the configured allowlist").schema(new StringSchema()));
                    if (path.endsWith("/refresh")) security.addList("RefreshCookie");
                }
                operation.setSecurity(security.isEmpty() ? new ArrayList<>() : List.of(security));
                if (group.equals("payments")) return; // Provider acknowledgements and redirects have their own response contract.
                addProblem(operation, "500", "Unexpected server error; no internal details are exposed");
                if (!group.equals("public")) {
                    addProblem(operation, "400", "Invalid input or request format; validation includes fieldErrors");
                    if (!path.endsWith("/csrf")) addProblem(operation, "403", "Insufficient permission, invalid Origin or CSRF");
                    if (!path.endsWith("/register") && !path.endsWith("/csrf")) addProblem(operation, "401", "Missing or invalid authentication");
                }
                if (group.equals("auth") && method.name().equals("POST") && !path.endsWith("/logout")) {
                    var rateLimit = problemResponse("Rate limit exceeded");
                    rateLimit.addHeaderObject("Retry-After", new io.swagger.v3.oas.models.headers.Header()
                            .schema(new IntegerSchema()).description("Seconds before retry"));
                    operation.getResponses().addApiResponse("429", rateLimit);
                }
                if (path.equals("/api/v1/auth/register") || path.endsWith("/profile") && method.name().equals("PUT"))
                    addProblem(operation, "409", "Account information conflicts with an existing account");
                if (path.endsWith("/shipments") && method.name().equals("POST")) {
                    addProblem(operation, "409", "IDEMPOTENCY_CONFLICT or FEE_CHANGED; currentFee is included for fee changes");
                    addProblem(operation, "502", "Invalid or unauthorized dependency response");
                    addProblem(operation, "503", "Dependency or tracking code temporarily unavailable");
                }
                if (path.equals("/api/v1/customer/shipments/{id}"))
                    addProblem(operation, "404", "Shipment does not exist or is owned by another customer");
                if (path.equals("/api/v1/customer/payments/{id}"))
                    addProblem(operation, "404", "Payment does not exist or its shipment is owned by another customer");
                if (path.endsWith("/cash-confirmations")) {
                    addProblem(operation, "404", "Shipment does not exist");
                    addProblem(operation, "409", "CASH method/amount mismatch, receipt conflict, already collected or requires reconciliation");
                }
                if (path.endsWith("/cancellations")) {
                    addProblem(operation, "404", "Shipment does not exist or is owned by another customer");
                    addProblem(operation, "409", "CANCELLATION_CONFLICT: request key or reason differs from the recorded request");
                }
                if (path.equals("/api/v1/customer/shipments/{id}/payments/vnpay")) {
                    addProblem(operation, "404", "Shipment does not exist or is owned by another customer");
                    addProblem(operation, "409", "Payment is not allowed, already paid, requires reconciliation or has an unsupported amount");
                    addProblem(operation, "503", "VNPay configuration is unavailable or differs from the existing attempt");
                }
                operation.getResponses().values().forEach(response -> response.addHeaderObject("X-Correlation-ID",
                        new io.swagger.v3.oas.models.headers.Header().schema(new StringSchema().format("uuid"))));
            }));
        };
    }

    private static void addProblem(io.swagger.v3.oas.models.Operation operation, String status, String description) {
        operation.getResponses().addApiResponse(status, problemResponse(description));
    }

    private static ApiResponse problemResponse(String description) {
        return new ApiResponse().description(description).content(new Content().addMediaType("application/problem+json",
                new MediaType().schema(new Schema<>().$ref("#/components/schemas/ApiProblem"))));
    }
}
