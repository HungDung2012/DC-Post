package com.dcpost.customer.shipment;
import com.dcpost.customer.shipment.service.*;
import com.dcpost.customer.shipment.repository.*;
import com.dcpost.customer.shipment.entity.*;
import com.dcpost.customer.shipment.config.*;
import com.dcpost.customer.shipment.model.*;
import com.dcpost.customer.integration.config.*;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.*;
class ShipmentSyncIdentityTest {
 private com.fasterxml.jackson.databind.JsonNode claim(Long owner,CreationChannel channel){
  var repository=mock(ShipmentRepository.class);var shipment=mock(Shipment.class);
  var now=Instant.parse("2026-12-01T00:00:00Z");
  when(repository.claimSync(eq(41L),eq(now),anyInt())).thenReturn(1);
  when(repository.findById(41L)).thenReturn(Optional.of(shipment));
  when(shipment.getTrackingCode()).thenReturn("DC123");when(shipment.getCustomerId()).thenReturn(owner);
  when(shipment.getCreationChannel()).thenReturn(channel);when(shipment.getPickupMethod()).thenReturn(PickupMethod.HOME_PICKUP);
  when(shipment.getItems()).thenReturn(List.of());
  var policy=new ShipmentSyncProperties(5,Duration.ofMinutes(2),Duration.ofSeconds(5),Duration.ofSeconds(20),Duration.ofMinutes(1));
  var integration=new IntegrationProperties("http://localhost","http://localhost","http://localhost",Duration.ofSeconds(1),Duration.ofSeconds(1));
  var submission=new ShipmentSyncStateService(repository,policy,integration).tryClaim(41,now).orElseThrow().submission();
  return new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(submission);
 }
 @Test void mapsOnlinePersistedOwnerAndChannel(){
  var json=claim(42L,CreationChannel.ONLINE);
  assertThat(json.path("externalCustomerId").asLong()).isEqualTo(42);
  assertThat(json.path("creationChannel").asText()).isEqualTo("ONLINE");
 }
 @Test void counterHasNoFabricatedOwnerAndPreservesChannel(){
  var json=claim(null,CreationChannel.COUNTER);
  assertThat(json.path("externalCustomerId").isNull()).isTrue();
  assertThat(json.path("creationChannel").asText()).isEqualTo("COUNTER");
 }
}
