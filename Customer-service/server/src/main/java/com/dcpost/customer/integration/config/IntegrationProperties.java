package com.dcpost.customer.integration.config;

import java.time.Duration;
import java.net.URI;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("customer.integration")
public record IntegrationProperties(String pricingBaseUrl, String warehouseBaseUrl, String shippingBaseUrl,
        Duration connectTimeout, Duration readTimeout, String warehouseApiKey) {
    public IntegrationProperties(String pricingBaseUrl,String warehouseBaseUrl,String shippingBaseUrl,
            Duration connectTimeout,Duration readTimeout) {
        this(pricingBaseUrl,warehouseBaseUrl,shippingBaseUrl,connectTimeout,readTimeout,null);
    }
    @org.springframework.boot.context.properties.bind.ConstructorBinding
    public IntegrationProperties {
        if(pricingBaseUrl!=null && !pricingBaseUrl.isBlank()) validateUrl(pricingBaseUrl);
        validateUrl(warehouseBaseUrl);
        validateUrl(shippingBaseUrl);
        if (connectTimeout == null || readTimeout == null || connectTimeout.isNegative() || connectTimeout.isZero()
                || readTimeout.isNegative() || readTimeout.isZero())
            throw new IllegalArgumentException("Integration timeouts must be positive");
    }
    private static void validateUrl(String url) {
        if(url==null || url.isBlank()) throw new IllegalArgumentException("Integration base URL is required");
        URI uri=URI.create(url);
        if (!("http".equals(uri.getScheme()) || "https".equals(uri.getScheme())) || uri.getHost()==null
                || uri.getUserInfo()!=null || uri.getQuery()!=null || uri.getFragment()!=null)
            throw new IllegalArgumentException("Integration base URL must be an HTTP(S) endpoint without credentials");
    }
}
