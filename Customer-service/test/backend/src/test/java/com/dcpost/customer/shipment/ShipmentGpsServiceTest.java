package com.dcpost.customer.shipment;
import com.dcpost.customer.integration.gps.*;
import com.dcpost.customer.shipment.dto.*;
import com.dcpost.customer.shipment.service.*;
import com.dcpost.customer.shipment.model.*;
import com.dcpost.customer.security.CustomerPrincipal;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
class ShipmentGpsServiceTest {
 final Instant now=Instant.parse("2026-12-06T12:00:00Z");
 ShipmentReadService reader=mock(ShipmentReadService.class);
 AdminGpsClient client=mock(AdminGpsClient.class);
 ShipmentGpsService service=new ShipmentGpsService(reader,client,Clock.fixed(now,ZoneOffset.UTC));
 ShipmentDetailResponse.Snapshot snapshot(SyncStatus sync,CancellationStatus cancel){return new ShipmentDetailResponse.Snapshot(7L,"DC-OWN",null,null,null,List.of(),null,null,null,null,null,null,now,sync,cancel,null,null);}
 @Test void otherOwnerIsRejectedBeforeAnyNetwork(){when(reader.detail(1,7)).thenThrow(new ShipmentQueryException(ShipmentQueryException.Code.SHIPMENT_NOT_FOUND));assertThatThrownBy(()->service.get(new CustomerPrincipal(1,0),7)).isInstanceOf(ShipmentQueryException.class);verifyNoInteractions(client);}
 @Test void localCancellationAndUnsyncedNeverCallAdmin(){when(reader.detail(1,7)).thenReturn(snapshot(SyncStatus.CANCELLED,CancellationStatus.CONFIRMED),snapshot(SyncStatus.PENDING,CancellationStatus.NONE));assertThat(service.get(new CustomerPrincipal(1,0),7).availability()).isEqualTo("COMPLETED");assertThat(service.get(new CustomerPrincipal(1,0),7).availability()).isEqualTo("NOT_SYNCED");verifyNoInteractions(client);}
 @Test void recordedTimeDeterminesStalenessAndZeroCoordinatesRemainReal(){when(reader.detail(1,7)).thenReturn(snapshot(SyncStatus.SYNCED,CancellationStatus.NONE));when(client.get("DC-OWN",1)).thenReturn(new ShipmentGpsResponse("AVAILABLE","IN_TRANSIT",new ShipmentGpsResponse.Location(0,0,null,now.minusSeconds(120),now)),new ShipmentGpsResponse("AVAILABLE","IN_TRANSIT",new ShipmentGpsResponse.Location(1,2,3.0,now.minusSeconds(121),now)));assertThat(service.get(new CustomerPrincipal(1,0),7).availability()).isEqualTo("AVAILABLE");var stale=service.get(new CustomerPrincipal(1,0),7);assertThat(stale.availability()).isEqualTo("STALE");assertThat(stale.location().latitude()).isEqualTo(1);}
 @Test void integrationFailureHasNoCoordinatesOrIdentity() throws Exception {when(reader.detail(1,7)).thenReturn(snapshot(SyncStatus.SYNCED,CancellationStatus.NONE));when(client.get("DC-OWN",1)).thenThrow(new com.dcpost.customer.integration.common.IntegrationException(com.dcpost.customer.integration.common.IntegrationException.Kind.UNAVAILABLE,false));var result=service.get(new CustomerPrincipal(1,0),7);assertThat(result.availability()).isEqualTo("UNAVAILABLE");assertThat(result.location()).isNull();var json=new ObjectMapper().writeValueAsString(result);assertThat(json).doesNotContain("customer_id","shipper","trackingCode","recipient");}
}
