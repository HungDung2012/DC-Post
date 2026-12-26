package com.dcpost.customer.shipment;

import com.dcpost.customer.integration.config.IntegrationConfiguration;
import com.dcpost.customer.integration.pricing.PricingClient;
import com.dcpost.customer.integration.pricing.dto.FeeRequest;
import com.dcpost.customer.integration.warehouse.WarehouseClient;
import com.dcpost.customer.shipment.dto.*;
import com.dcpost.customer.shipment.model.*;
import com.dcpost.customer.shipment.repository.*;
import com.dcpost.customer.shipment.service.*;
import jakarta.validation.Validation;
import java.math.BigDecimal;
import java.time.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class LocalPricingContractTest {
 private static final Instant NOW=Instant.parse("2026-12-01T00:00:00Z");
 private ApplicationContextRunner context(){
  return new ApplicationContextRunner().withUserConfiguration(IntegrationConfiguration.class)
   .withBean(Clock.class,()->Clock.fixed(NOW,ZoneOffset.UTC))
   .withPropertyValues("customer.integration.pricing-base-url=http://127.0.0.1:1",
    "customer.integration.warehouse-base-url=http://127.0.0.1:1","customer.integration.shipping-base-url=http://127.0.0.1:1",
    "customer.integration.connect-timeout=100ms","customer.integration.read-timeout=100ms");
 }
 private FeeRequest request(String weight){return new FeeRequest("Origin","Destination",new BigDecimal(weight),BigDecimal.TEN,BigDecimal.TEN,BigDecimal.TEN);}
 @ParameterizedTest @CsvSource({"0.001,20000","0.999,20000","1,20000","1.000,20000","1.001,25000","1.999,25000","2,25000","2.001,30000","10.125,70000"})
 void chargesEveryAdditionalStartedKgExactly(String weight,String fee){
  context().run(ctx->{assertThat(ctx).hasNotFailed();var quote=ctx.getBean(PricingClient.class).quote(request(weight));
   assertThat(quote.amount()).isEqualByComparingTo(fee);assertThat(quote.currency()).isEqualTo("VND");assertThat(quote.receivedAt()).isEqualTo(NOW);});
 }
 @Test void defaultPricingNeedsNoExternalUrl(){
  context().withPropertyValues("customer.integration.pricing-base-url=").run(ctx->{assertThat(ctx).hasNotFailed();assertThat(ctx.getBean(PricingClient.class).quote(request("2")).amount()).isEqualByComparingTo("25000");});
 }
 @Test void supportsConfigurableWholeVndRates(){
  context().withPropertyValues("customer.pricing.first-kg-fee=23000","customer.pricing.additional-kg-fee=7000")
   .run(ctx->{assertThat(ctx).hasNotFailed();assertThat(ctx.getBean(PricingClient.class).quote(request("2.001")).amount()).isEqualByComparingTo("37000");});
 }
 @ParameterizedTest @CsvSource({"-1,5000","20000,-1","20000.5,5000","20000,5000.1"})
 void rejectsInvalidConfiguredRates(String first,String additional){
  context().withPropertyValues("customer.pricing.first-kg-fee="+first,"customer.pricing.additional-kg-fee="+additional).run(ctx->assertThat(ctx).hasFailed());
 }
 @Test void existingCreateRequiresConfirmationAndPersistsOnlyAuthoritativeLocalFee(){
  context().run(ctx->{
   var pricing=ctx.getBean(PricingClient.class);var repository=mock(ShipmentRepository.class);var codes=mock(TrackingCodeGenerator.class);
   when(codes.generate()).thenReturn("DC123");when(repository.saveAndFlush(any())).thenAnswer(call->call.getArgument(0));
   try(var validator=Validation.buildDefaultValidatorFactory()){
    var creation=new ShipmentCreationService(repository,new ShipmentWriteService(repository,codes,Clock.fixed(NOW,ZoneOffset.UTC)),pricing,mock(WarehouseClient.class),validator.getValidator());
    var original=ShipmentCreationServiceTest.request(PickupMethod.HOME_PICKUP,PaymentMethod.CASH);
    assertThatThrownBy(()->creation.create(ShipmentCreationServiceTest.CUSTOMER,"wrong-fee",original))
     .isInstanceOfSatisfying(ShipmentCreationException.class,e->{assertThat(e.code()).isEqualTo(ShipmentCreationException.Code.FEE_CHANGED);assertThat(e.currentFee()).isEqualByComparingTo("20000");});
    verify(repository,never()).saveAndFlush(any());
    var confirmed=new CreateShipmentRequest(original.sender(),original.recipient(),original.parcel(),original.items(),original.pickupMethod(),null,original.paymentMethod(),new BigDecimal("20000"),null);
    var result=creation.create(ShipmentCreationServiceTest.CUSTOMER,"confirmed",confirmed);
    assertThat(result.shippingFee()).isEqualByComparingTo("20000");assertThat(result.syncStatus()).isEqualTo(SyncStatus.PENDING);
    verify(repository).saveAndFlush(argThat(shipment->shipment.getShippingFee().compareTo(new BigDecimal("20000"))==0));
   }
  });
 }
}
