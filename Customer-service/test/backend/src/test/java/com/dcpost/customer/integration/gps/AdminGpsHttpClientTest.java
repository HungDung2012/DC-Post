package com.dcpost.customer.integration.gps;
import com.dcpost.customer.integration.common.IntegrationException;
import com.sun.net.httpserver.HttpServer;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import org.junit.jupiter.api.*;
import static org.assertj.core.api.Assertions.*;
class AdminGpsHttpClientTest {
 HttpServer server; String body; int status=200; String requested,key;
 final Instant now=Instant.parse("2026-12-06T12:00:00Z");
 final String valid="{\"tracking_code\":\"DC-X\",\"external_customer_id\":7,\"current_status\":\"IN_TRANSIT\",\"availability\":\"AVAILABLE\",\"location\":{\"latitude\":0,\"longitude\":0,\"accuracy_m\":null,\"recorded_at\":\"2026-12-06T11:59:00Z\",\"received_at\":\"2026-12-06T12:00:00Z\"}}";
 @BeforeEach void start() throws Exception {server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);server.createContext("/",x->{requested=x.getRequestURI().toString();key=x.getRequestHeaders().getFirst("X-API-Key");byte[] bytes=body.getBytes(StandardCharsets.UTF_8);x.sendResponseHeaders(status,bytes.length);try(var out=x.getResponseBody()){out.write(bytes);}});server.start();body=valid;}
 @AfterEach void stop(){server.stop(0);}
 AdminGpsHttpClient client(){return new AdminGpsHttpClient("http://127.0.0.1:"+server.getAddress().getPort(),"private-test-key",Clock.fixed(now,ZoneOffset.UTC));}
 @Test void validContractSendsPersistedOwnerAndKey(){var result=client().get("DC-X",7);assertThat(result.location().latitude()).isZero();assertThat(result.location().longitude()).isZero();assertThat(requested).isEqualTo("/api/v1/internal/shipments/DC-X/location?customer_id=7");assertThat(key).isEqualTo("private-test-key");}
 @Test void rejectsOwnerCodeStatusAndLocationContractViolations(){String[] malformed={valid.replace("DC-X","OTHER"),valid.replace("customer_id\":7","customer_id\":8"),valid.replace("IN_TRANSIT","DELIVERED"),valid.replace("IN_TRANSIT","UNKNOWN"),valid.replace("AVAILABLE","STALE"),valid.replace("latitude\":0","latitude\":91"),valid.replace("longitude\":0","longitude\":181"),valid.replace("latitude\":0","latitude\":\"0\""),valid.replace("accuracy_m\":null","accuracy_m\":-1"),valid.replace("2026-12-06T11:59:00Z","2026-12-06T12:01:01Z"),valid.replace("2026-12-06T12:00:00Z","2026-12-06T12:01:01Z"),valid.replace("2026-12-06T11:59:00Z","invalid"),valid.replace("AVAILABLE","NOT_ASSIGNED")};for(String input:malformed){body=input;assertThatThrownBy(()->client().get("DC-X",7)).as(input).isInstanceOf(IntegrationException.class);}}
 @Test void nonLocationStatesAreAcceptedOnlyWithNullLocation(){body="{\"tracking_code\":\"DC-X\",\"external_customer_id\":7,\"current_status\":\"DELIVERED\",\"availability\":\"COMPLETED\",\"location\":null}";assertThat(client().get("DC-X",7).location()).isNull();body=body.replace("COMPLETED","NO_LOCATION");assertThatThrownBy(()->client().get("DC-X",7)).isInstanceOf(IntegrationException.class);}
 @Test void notAssignedRequiresMovingShipment(){body="{\"tracking_code\":\"DC-X\",\"external_customer_id\":7,\"current_status\":\"CREATED\",\"availability\":\"NOT_ASSIGNED\",\"location\":null}";assertThatThrownBy(()->client().get("DC-X",7)).isInstanceOf(IntegrationException.class);}
 @Test void statusErrorsAndBlankConfigurationFailSafely(){status=503;assertThatThrownBy(()->client().get("DC-X",7)).isInstanceOf(IntegrationException.class);assertThatThrownBy(()->new AdminGpsHttpClient("broken","",Clock.systemUTC()).get("DC-X",7)).isInstanceOf(IntegrationException.class);}
 @Test void rejectsTrailingJsonAndDuplicateOwnerFields(){body=valid+" {}";assertThatThrownBy(()->client().get("DC-X",7)).isInstanceOf(IntegrationException.class);body=valid.replace("\"external_customer_id\":7","\"external_customer_id\":8,\"external_customer_id\":7");assertThatThrownBy(()->client().get("DC-X",7)).isInstanceOf(IntegrationException.class);}
 @Test void oversizedResponsesFailBeforeMapping(){body=" ".repeat(65537)+valid;assertThatThrownBy(()->client().get("DC-X",7)).isInstanceOf(IntegrationException.class);}
}
