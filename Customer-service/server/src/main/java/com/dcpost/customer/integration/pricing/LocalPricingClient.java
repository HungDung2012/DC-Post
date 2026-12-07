package com.dcpost.customer.integration.pricing;

import com.dcpost.customer.integration.config.PricingProperties;
import com.dcpost.customer.integration.pricing.dto.*;
import com.dcpost.customer.integration.common.IntegrationException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;

/** Authoritative local tariff: first kg plus every additional started kg. */
public class LocalPricingClient implements PricingClient {
    private final PricingProperties rates;
    private final Clock clock;
    public LocalPricingClient(PricingProperties rates,Clock clock){this.rates=rates;this.clock=clock;}
    @Override public FeeQuote quote(FeeRequest request) {
        if(request==null || request.weightKg()==null || request.weightKg().signum()<=0)
            throw new IllegalArgumentException("Weight must be positive");
        var additionalKg=request.weightKg().subtract(BigDecimal.ONE).max(BigDecimal.ZERO).setScale(0,RoundingMode.CEILING);
        var amount=rates.firstKgFee().add(additionalKg.multiply(rates.additionalKgFee()));
        if(amount.compareTo(new BigDecimal("9999999999999"))>0)
            throw new IntegrationException(IntegrationException.Kind.INVALID_RESPONSE,false);
        return new FeeQuote(amount,"VND",clock.instant());
    }
}
