package com.dcpost.customer.shipment.service;
import com.dcpost.customer.integration.pricing.PricingClient;
import com.dcpost.customer.integration.pricing.dto.*;
import com.dcpost.customer.integration.common.IntegrationException;
import com.dcpost.customer.shipment.dto.CustomerQuoteRequest;
import jakarta.validation.*;
import java.math.BigDecimal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
@Service
public class CustomerQuoteService {
 private final PricingClient pricing; private final Validator validator;
 public CustomerQuoteService(PricingClient pricing,Validator validator){this.pricing=pricing;this.validator=validator;}
 @Transactional(propagation=Propagation.NEVER)
 public FeeQuote quote(CustomerQuoteRequest request){
  var violations=validator.validate(request);
  if(!violations.isEmpty())throw new ConstraintViolationException(violations);
  var parcel=request.parcel();
  var quote=pricing.quote(new FeeRequest(request.originAddress(),request.destinationAddress(),parcel.weightKg(),parcel.lengthCm(),parcel.widthCm(),parcel.heightCm()));
  if(quote==null||quote.amount()==null||!"VND".equals(quote.currency())||quote.amount().signum()<0||quote.amount().stripTrailingZeros().scale()>0||quote.amount().compareTo(new BigDecimal("9999999999999"))>0)
   throw new IntegrationException(IntegrationException.Kind.INVALID_RESPONSE,false);
  return quote;
 }
}
