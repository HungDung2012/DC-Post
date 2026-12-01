package com.dcpost.customer.quote;
import com.dcpost.customer.shipment.service.CustomerQuoteService;
import com.dcpost.customer.shipment.dto.CustomerQuoteRequest;
import com.dcpost.customer.shipment.dto.CreateShipmentRequest.Parcel;
import com.dcpost.customer.integration.pricing.PricingClient;
import com.dcpost.customer.integration.pricing.dto.*;
import com.dcpost.customer.integration.common.IntegrationException;
import java.math.BigDecimal;
import java.time.Instant;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
class CustomerQuoteServiceTest {
 private CustomerQuoteRequest request(){return new CustomerQuoteRequest(" Hanoi "," Hue ",new Parcel(new BigDecimal("1"),new BigDecimal("2"),new BigDecimal("3"),new BigDecimal("4")));}
 /** Forwards normalized addresses and parcel to pricing. */
 @Test void Test_forwardsNormalizedAddressesAndParcelToPricing_001(){
  var pricing=mock(PricingClient.class);var quote=new FeeQuote(new BigDecimal("40000"),"VND",Instant.now());
  when(pricing.quote(any())).thenReturn(quote);
  try(var factory=Validation.buildDefaultValidatorFactory()){
   assertThat(new CustomerQuoteService(pricing,factory.getValidator()).quote(request())).isEqualTo(quote);
   verify(pricing).quote(new FeeRequest("Hanoi","Hue",new BigDecimal("1"),new BigDecimal("2"),new BigDecimal("3"),new BigDecimal("4")));
  }
 }
 /** Rejects foreign currency and fractional fees. */
 @Test void Test_rejectsForeignCurrencyAndFractionalFees_001(){
  for(var quote:new FeeQuote[]{new FeeQuote(BigDecimal.ONE,"USD",Instant.now()),new FeeQuote(new BigDecimal("1.5"),"VND",Instant.now())}){
   var pricing=mock(PricingClient.class);when(pricing.quote(any())).thenReturn(quote);
   try(var factory=Validation.buildDefaultValidatorFactory()){
    assertThatThrownBy(()->new CustomerQuoteService(pricing,factory.getValidator()).quote(request())).isInstanceOf(IntegrationException.class);
   }
  }
 }
 /** Invalid parcel never calls provider. */
 @Test void Test_invalidParcelNeverCallsProvider_001(){
  var pricing=mock(PricingClient.class);
  try(var factory=Validation.buildDefaultValidatorFactory()){
   assertThatThrownBy(()->new CustomerQuoteService(pricing,factory.getValidator()).quote(new CustomerQuoteRequest(" ","Hue",null))).isInstanceOf(jakarta.validation.ConstraintViolationException.class);
   verifyNoInteractions(pricing);
  }
 }
 /** Preserves timeout without inventing fee. */
 @Test void Test_preservesTimeoutWithoutInventingFee_001(){
  var pricing=mock(PricingClient.class);
  var timeout=new IntegrationException(IntegrationException.Kind.UNAVAILABLE,false);
  when(pricing.quote(any())).thenThrow(timeout);
  try(var factory=Validation.buildDefaultValidatorFactory()){
   assertThatThrownBy(()->new CustomerQuoteService(pricing,factory.getValidator()).quote(request())).isSameAs(timeout);
  }
 }
}
