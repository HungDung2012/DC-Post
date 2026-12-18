package com.dcpost.customer.integration.config;

import java.math.BigDecimal;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("customer.pricing")
public record PricingProperties(Mode mode,BigDecimal firstKgFee,BigDecimal additionalKgFee) {
    public enum Mode { LOCAL, HTTP }
    public PricingProperties {
        mode=mode==null?Mode.LOCAL:mode;
        firstKgFee=rate(firstKgFee==null?new BigDecimal("20000"):firstKgFee);
        additionalKgFee=rate(additionalKgFee==null?new BigDecimal("5000"):additionalKgFee);
    }
    private static BigDecimal rate(BigDecimal rate) {
        if(rate.signum()<0 || rate.stripTrailingZeros().scale()>0
                || rate.compareTo(new BigDecimal("9999999999999"))>0)
            throw new IllegalArgumentException("Pricing rates must be non-negative whole VND amounts within the shipping fee limit");
        return rate.setScale(0);
    }
}
