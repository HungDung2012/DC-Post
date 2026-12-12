package com.dcpost.customer.shipment;

import com.dcpost.customer.common.exception.ApiExceptionHandler;
import com.dcpost.customer.integration.pricing.PricingClient;
import com.dcpost.customer.integration.common.IntegrationException;
import com.dcpost.customer.integration.pricing.dto.FeeQuote;
import com.dcpost.customer.integration.warehouse.WarehouseClient;
import com.dcpost.customer.integration.warehouse.dto.DropOffLocation;
import com.dcpost.customer.security.CustomerPrincipal;
import com.dcpost.customer.shipment.controller.ShipmentController;
import com.dcpost.customer.shipment.dto.CreateShipmentRequest;
import com.dcpost.customer.shipment.dto.CreateShipmentRequest.*;
import com.dcpost.customer.shipment.dto.CounterShipmentRequest;
import com.dcpost.customer.shipment.dto.ShipmentDetailResponse;
import com.dcpost.customer.shipment.dto.ShipmentListResponse;
import com.dcpost.customer.security.InternalApiKeyFilter.ServicePrincipal;
import com.dcpost.customer.shipment.entity.Shipment;
import com.dcpost.customer.shipment.model.*;
import com.dcpost.customer.shipment.repository.ShipmentRepository;
import com.dcpost.customer.shipment.service.*;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import jakarta.validation.Validation;
import jakarta.validation.ValidatorFactory;
import java.math.BigDecimal;
import java.time.*;
import java.util.List;
import java.util.Optional;
import java.sql.SQLException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.junit.jupiter.api.*;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ShipmentCreationServiceTest {
    private static final JsonMapper JSON = JsonMapper.builder()
            .findAndAddModules().disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES).build();
    static final Instant NOW = Instant.parse("2026-11-24T00:00:00Z");
    static final CustomerPrincipal CUSTOMER = new CustomerPrincipal(1, 0);
    static final BigDecimal FEE = new BigDecimal("25000");
    static ValidatorFactory validation;
    ShipmentRepository shipments;
    PricingClient pricing;
    WarehouseClient warehouses;
    TrackingCodeGenerator codes;
    ShipmentCreationService service;

    @BeforeAll static void openValidation() { validation = Validation.buildDefaultValidatorFactory(); }
    @AfterAll static void closeValidation() { validation.close(); }
    @BeforeEach void setup() {
        shipments = mock(ShipmentRepository.class);
        pricing = mock(PricingClient.class);
        warehouses = mock(WarehouseClient.class);
        codes = mock(TrackingCodeGenerator.class);
        when(codes.generate()).thenReturn("DC00000000000000000000000000000001");
        when(shipments.saveAndFlush(any())).thenAnswer(call -> call.getArgument(0));
        when(pricing.quote(any())).thenReturn(new FeeQuote(FEE, "VND", NOW));
        when(warehouses.getDropOffLocations()).thenReturn(List.of(new DropOffLocation("101", "Office", "Address")));
        service = new ShipmentCreationService(shipments,
                new ShipmentWriteService(shipments, codes, Clock.fixed(NOW, ZoneOffset.UTC)),
                pricing, warehouses, validation.getValidator());
    }

    static CreateShipmentRequest request(PickupMethod pickup, PaymentMethod payment) {
        return new CreateShipmentRequest(new Contact(" Sender ", "+84 900-000-000", " Origin "),
                new Contact("Recipient", "0911111111", "Destination"),
                new Parcel(new BigDecimal("1.000"), BigDecimal.TEN, BigDecimal.TEN, BigDecimal.TEN),
                List.of(new Item(" Book ", "Books", 2, new BigDecimal("100000"), null),
                        new Item("Pen", "Stationery", 1, new BigDecimal("5000"), " Blue ")),
                pickup, pickup == PickupMethod.DROP_OFF ? 101 : null, payment, FEE, " Fragile ");
    }

    /** Online CASH saves normalized snapshots and all items with a pending sync task. */
    @Test void Test_create_001() {
        var result = service.create(CUSTOMER, "request-1", request(PickupMethod.HOME_PICKUP, PaymentMethod.CASH));
        assertThat(result).isNotNull();
        assertThat(result.shippingFee()).isEqualByComparingTo(FEE);
        assertThat(result.syncStatus()).isEqualTo(SyncStatus.PENDING);
        var capture = ArgumentCaptor.forClass(Shipment.class);
        verify(shipments).saveAndFlush(capture.capture());
        var saved = capture.getValue();
        assertThat(saved.getSenderName()).isEqualTo("Sender");
        assertThat(saved.getSenderPhone()).isEqualTo("0900000000");
        assertThat(saved.getItems()).hasSize(2);
        assertThat(saved.getItems().getFirst().getName()).isEqualTo("Book");
        assertThat(saved.getCreatedBy()).isEqualTo(1);
        assertThat(saved.getCustomerId()).isEqualTo(1);
        assertThat(saved.getCreationChannel()).isEqualTo(CreationChannel.ONLINE);
        assertThat(saved.getSyncNextAttemptAt()).isEqualTo(NOW);
        verifyNoInteractions(warehouses);
    }

    /** DROP_OFF requires a location provided by Warehouse and VNPay waits for payment. */
    @Test void Test_create_002() {
        var result = service.create(CUSTOMER, "request-2", request(PickupMethod.DROP_OFF, PaymentMethod.VNPAY));
        assertThat(result.syncStatus()).isEqualTo(SyncStatus.WAITING_PAYMENT);
        var capture = ArgumentCaptor.forClass(Shipment.class);
        verify(shipments).saveAndFlush(capture.capture());
        assertThat(capture.getValue().getDropOffWarehouseId()).isEqualTo(101);
        assertThat(capture.getValue().getSyncNextAttemptAt()).isNull();
        verify(warehouses).getDropOffLocations();
    }

    /** A missing or unsupported drop-off location never creates a shipment. */
    @Test void Test_create_003() {
        var base = request(PickupMethod.DROP_OFF, PaymentMethod.CASH);
        var missing = new CreateShipmentRequest(base.sender(), base.recipient(), base.parcel(), base.items(),
                base.pickupMethod(), null, base.paymentMethod(), FEE, null);
        assertThatThrownBy(() -> service.create(CUSTOMER, "missing", missing))
                .isInstanceOf(ShipmentCreationException.class);
        when(warehouses.getDropOffLocations()).thenReturn(List.of(new DropOffLocation("uuid-office", "Other", "Address")));
        assertThatThrownBy(() -> service.create(CUSTOMER, "unknown", base))
                .isInstanceOf(ShipmentCreationException.class);
        verify(shipments, never()).saveAndFlush(any());
    }

    /** Changed backend pricing requires explicit reconfirmation and persists nothing. */
    @Test void Test_create_004() {
        when(pricing.quote(any())).thenReturn(new FeeQuote(new BigDecimal("30000"), "VND", NOW));
        assertThatThrownBy(() -> service.create(CUSTOMER, "changed", request(PickupMethod.HOME_PICKUP, PaymentMethod.CASH)))
                .isInstanceOfSatisfying(ShipmentCreationException.class, error -> {
                    assertThat(error.code()).isEqualTo(ShipmentCreationException.Code.FEE_CHANGED);
                    assertThat(error.currentFee()).isEqualByComparingTo("30000");
                });
        verify(shipments, never()).saveAndFlush(any());
    }

    /** Unavailable Pricing is propagated without a locally invented fee or persisted shipment. */
    @Test void Test_create_005() {
        var failure = new IntegrationException(IntegrationException.Kind.UNAVAILABLE, false);
        when(pricing.quote(any())).thenThrow(failure);
        assertThatThrownBy(() -> service.create(CUSTOMER, "unavailable", request(PickupMethod.HOME_PICKUP, PaymentMethod.CASH)))
                .isSameAs(failure);
        verify(shipments, never()).saveAndFlush(any());
    }

    /** Invalid parcel precision, missing items, invalid phones and fractional fees fail before dependencies. */
    @Test void Test_create_006() {
        var base = request(PickupMethod.HOME_PICKUP, PaymentMethod.CASH);
        var invalid = List.of(
                new CreateShipmentRequest(base.sender(), base.recipient(),
                        new Parcel(new BigDecimal("0.0001"), BigDecimal.TEN, BigDecimal.TEN, BigDecimal.TEN),
                        base.items(), base.pickupMethod(), null, base.paymentMethod(), FEE, null),
                new CreateShipmentRequest(base.sender(), base.recipient(), base.parcel(), List.of(),
                        base.pickupMethod(), null, base.paymentMethod(), FEE, null),
                new CreateShipmentRequest(new Contact("Sender", "invalid", "Origin"), base.recipient(), base.parcel(),
                        base.items(), base.pickupMethod(), null, base.paymentMethod(), FEE, null),
                new CreateShipmentRequest(base.sender(), base.recipient(), base.parcel(), base.items(),
                        base.pickupMethod(), null, base.paymentMethod(), new BigDecimal("25000.001"), null));
        for (var request : invalid)
            assertThatThrownBy(() -> service.create(CUSTOMER, "invalid", request))
                    .isInstanceOf(jakarta.validation.ConstraintViolationException.class);
        verifyNoInteractions(pricing, warehouses);
        verify(shipments, never()).saveAndFlush(any());
    }

    /** Request keys are bounded ASCII and local actor IDs cannot overflow provisional INT. */
    @Test void Test_create_007() {
        var base = request(PickupMethod.HOME_PICKUP, PaymentMethod.CASH);
        for (var key : List.of("", " ", "a".repeat(129), "khóa"))
            assertThatThrownBy(() -> service.create(CUSTOMER, key, base)).isInstanceOf(ShipmentCreationException.class);
        assertThatThrownBy(() -> service.create(new CustomerPrincipal((long) Integer.MAX_VALUE + 1, 0), "actor", base))
                .isInstanceOf(ShipmentCreationException.class);
        verifyNoInteractions(pricing, warehouses);
        verify(shipments, never()).saveAndFlush(any());
    }

    private Shipment saved() {
        var capture = ArgumentCaptor.forClass(Shipment.class);
        verify(shipments).saveAndFlush(capture.capture());
        return capture.getValue();
    }

    private CreateShipmentRequest financialRequest(PickupMethod pickup, PaymentMethod payment, String payer, String cod)
            throws Exception {
        ObjectNode body = JSON.valueToTree(request(pickup, payment));
        body.put("shippingPayer", payer);
        body.put("codAmount", new BigDecimal(cod));
        return JSON.treeToValue(body, CreateShipmentRequest.class);
    }

    @Test void omittedPayerAndCodDefaultOnCreationAndCounterCreation() throws Exception {
        var result = JSON.valueToTree(service.create(CUSTOMER, "defaults",
                request(PickupMethod.HOME_PICKUP, PaymentMethod.CASH)));
        assertThat(result.path("shippingPayer").asText()).isEqualTo("SENDER");
        assertThat(result.path("codAmount").isNumber()).isTrue();
        assertThat(result.path("recipientCollectAmount").isNumber()).isTrue();
        assertThat(result.path("codAmount").decimalValue()).isEqualByComparingTo("0");
        assertThat(result.path("recipientCollectAmount").decimalValue()).isEqualByComparingTo("0");

        ObjectNode counter = JSON.valueToTree(new CounterShipmentRequest(5, null,
                request(PickupMethod.DROP_OFF, PaymentMethod.CASH)));
        ((ObjectNode) counter.get("shipment")).remove(List.of("shippingPayer", "codAmount"));
        var counterResult = JSON.valueToTree(service.createCounter(new ServicePrincipal("warehouse"),
                "counter-defaults", JSON.treeToValue(counter, CounterShipmentRequest.class)));
        assertThat(counterResult.path("shippingPayer").asText()).isEqualTo("SENDER");
        assertThat(counterResult.path("codAmount").isNumber()).isTrue();
        assertThat(counterResult.path("recipientCollectAmount").isNumber()).isTrue();
        assertThat(counterResult.path("codAmount").decimalValue()).isEqualByComparingTo("0");
        assertThat(counterResult.path("recipientCollectAmount").decimalValue()).isEqualByComparingTo("0");
    }

    @ParameterizedTest
    @CsvSource({
        "SENDER,VNPAY,150000,WAITING_PAYMENT,150000",
        "SENDER,CASH,200000,PENDING,200000",
        "RECIPIENT,CASH,150000,PENDING,175000"
    })
    void creationReturnsTheRecipientAmountAndPreservesPaymentSyncStatus(
            String payer, PaymentMethod payment, String cod, SyncStatus status, String collect) throws Exception {
        var result = JSON.valueToTree(service.create(CUSTOMER, "financial",
                financialRequest(PickupMethod.HOME_PICKUP, payment, payer, cod)));
        assertThat(result.path("syncStatus").asText()).isEqualTo(status.name());
        assertThat(result.path("shippingPayer").asText()).isEqualTo(payer);
        assertThat(result.path("codAmount").decimalValue()).isEqualByComparingTo(cod);
        assertThat(result.path("recipientCollectAmount").decimalValue()).isEqualByComparingTo(collect);

        var shipment = saved();
        when(shipments.findByTrackingCode(shipment.getTrackingCode())).thenReturn(Optional.of(shipment));
        var snapshot = JSON.valueToTree(new InternalShipmentReadService(shipments).byTracking(shipment.getTrackingCode()))
                .path("shipment");
        var summary = JSON.valueToTree(ShipmentListResponse.Summary.from(shipment));
        for (var response : List.of(snapshot, summary)) {
            assertThat(response.path("shippingPayer").asText()).isEqualTo(payer);
            assertThat(response.path("codAmount").decimalValue()).isEqualByComparingTo(cod);
            assertThat(response.path("recipientCollectAmount").decimalValue()).isEqualByComparingTo(collect);
        }
    }

    @Test void recipientPayerRejectsVnPayBeforePricing() throws Exception {
        var request = financialRequest(PickupMethod.HOME_PICKUP, PaymentMethod.VNPAY, "RECIPIENT", "0");
        assertThatThrownBy(() -> service.create(CUSTOMER, "invalid-payment", request))
                .isInstanceOfSatisfying(ShipmentCreationException.class,
                        error -> assertThat(error.code()).isEqualTo(ShipmentCreationException.Code.INVALID_SHIPMENT));
        verifyNoInteractions(pricing);
    }

    @ParameterizedTest
    @ValueSource(strings = {"-1", "100.50", "10000000000000"})
    void invalidCodIsRejectedBeforePricing(String cod) throws Exception {
        var request = financialRequest(PickupMethod.HOME_PICKUP, PaymentMethod.CASH, "SENDER", cod);
        assertThatThrownBy(() -> service.create(CUSTOMER, "invalid-cod", request))
                .isInstanceOfSatisfying(jakarta.validation.ConstraintViolationException.class,
                        error -> assertThat(error.getConstraintViolations())
                                .anyMatch(violation -> violation.getPropertyPath().toString().equals("codAmount")));
        verifyNoInteractions(pricing);
    }

    @Test void changingThePayerOrCodConflictsWithAnExistingRequestKey() throws Exception {
        var first = service.create(CUSTOMER, "money-replay", request(PickupMethod.HOME_PICKUP, PaymentMethod.CASH));
        var stored = saved();
        when(shipments.findByCreationRequestScopeAndCreationRequestKey("customer:1", "money-replay"))
                .thenReturn(Optional.of(stored));
        assertThat(service.create(CUSTOMER, "money-replay",
                financialRequest(PickupMethod.HOME_PICKUP, PaymentMethod.CASH, "SENDER", "0.00"))).isEqualTo(first);
        for (var change : List.of(
                financialRequest(PickupMethod.HOME_PICKUP, PaymentMethod.CASH, "RECIPIENT", "0"),
                financialRequest(PickupMethod.HOME_PICKUP, PaymentMethod.CASH, "SENDER", "1"))) {
            assertThatThrownBy(() -> service.create(CUSTOMER, "money-replay", change))
                    .isInstanceOfSatisfying(ShipmentCreationException.class,
                            error -> assertThat(error.code()).isEqualTo(ShipmentCreationException.Code.IDEMPOTENCY_CONFLICT));
        }
    }

    @Test void defaultFinancialTermsRetainPreCodHashesForOnlineAndCounterRequests() {
        service.create(CUSTOMER, "legacy-online", request(PickupMethod.HOME_PICKUP, PaymentMethod.CASH));
        service.createCounter(new ServicePrincipal("warehouse"), "legacy-counter",
                new CounterShipmentRequest(5, null, request(PickupMethod.DROP_OFF, PaymentMethod.CASH)));

        var capture = ArgumentCaptor.forClass(Shipment.class);
        verify(shipments, times(2)).saveAndFlush(capture.capture());
        assertThat(capture.getAllValues()).extracting(Shipment::getCreationRequestHash).containsExactly(
                "0bcf895aaa81b777ac5af43be087a9aef9820efd2577eff5abf7d4497e90544d",
                "a34f392f286e9b926cede374b08664495d3a3406a34c1ee05e83ced51410ae69");
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void contactLocationsAreSavedAndExposedInCanonicalSnapshots(boolean counter) throws Exception {
        var body = locationRequest(counter);
        setLocation((ObjectNode) body.get("sender"), "21.0285000", "105.8542000", "Tầng 2, ngõ 12");
        setLocation((ObjectNode) body.get("recipient"), "0", "-180", "Cổng bên phải");
        var request = JSON.treeToValue(body, CreateShipmentRequest.class);
        if (counter) {
            service.createCounter(new ServicePrincipal("warehouse"), "pin", new CounterShipmentRequest(5, null, request));
        } else {
            service.create(CUSTOMER, "pin", request);
        }
        var stored = saved();
        when(shipments.findByTrackingCode(stored.getTrackingCode())).thenReturn(Optional.of(stored));
        var detail = ShipmentDetailResponse.Snapshot.from(stored);
        var canonical = new InternalShipmentReadService(shipments).byTracking(stored.getTrackingCode()).shipment();
        for (var response : List.<JsonNode>of(JSON.valueToTree(detail), JSON.valueToTree(canonical))) {
            assertThat(response.at("/sender/latitude").isNumber()).isTrue();
            assertThat(response.at("/sender/latitude").decimalValue()).isEqualByComparingTo("21.0285");
            assertThat(response.at("/sender/longitude").decimalValue()).isEqualByComparingTo("105.8542");
            assertThat(response.at("/sender/addressNote").asText()).isEqualTo("Tầng 2, ngõ 12");
            assertThat(response.at("/recipient/latitude").isNumber()).isTrue();
            assertThat(response.at("/recipient/latitude").decimalValue()).isEqualByComparingTo("0");
            assertThat(response.at("/recipient/longitude").decimalValue()).isEqualByComparingTo("-180");
            assertThat(response.at("/recipient/addressNote").asText()).isEqualTo("Cổng bên phải");
        }
    }

    @Test void explicitNullLocationsReplayTheLegacyRequestHash() throws Exception {
        var body = locationRequest(false);
        for (var party : List.of("sender", "recipient")) {
            var contact = (ObjectNode) body.get(party);
            contact.putNull("latitude").putNull("longitude").putNull("addressNote");
        }
        service.create(CUSTOMER, "legacy-location", JSON.treeToValue(body, CreateShipmentRequest.class));
        assertThat(saved().getCreationRequestHash())
                .isEqualTo("0bcf895aaa81b777ac5af43be087a9aef9820efd2577eff5abf7d4497e90544d");
    }

    @Test void changingAContactNoteOrPinConflictsWithAnExistingRequestKey() throws Exception {
        var body = locationRequest(false);
        var sender = (ObjectNode) body.get("sender");
        setLocation(sender, "21.0285", "105.8542", "Tầng 2");
        var first = service.create(CUSTOMER, "location-replay", JSON.treeToValue(body, CreateShipmentRequest.class));
        var stored = saved();
        when(shipments.findByCreationRequestScopeAndCreationRequestKey("customer:1", "location-replay"))
                .thenReturn(Optional.of(stored));
        sender.put("latitude", new BigDecimal("21.0285000"));
        assertThat(service.create(CUSTOMER, "location-replay", JSON.treeToValue(body, CreateShipmentRequest.class)))
                .isEqualTo(first);
        for (var change : List.of("addressNote", "latitude")) {
            var edited = body.deepCopy();
            var contact = (ObjectNode) edited.get("sender");
            if (change.equals("addressNote")) contact.put(change, "Tầng 3");
            else contact.put(change, new BigDecimal("21"));
            var request = JSON.treeToValue(edited, CreateShipmentRequest.class);
            assertThatThrownBy(() -> service.create(CUSTOMER, "location-replay", request))
                    .isInstanceOfSatisfying(ShipmentCreationException.class,
                            error -> assertThat(error.code()).isEqualTo(ShipmentCreationException.Code.IDEMPOTENCY_CONFLICT));
        }
    }

    @ParameterizedTest
    @CsvSource({"21,", "95,105", "21,181"})
    void invalidContactCoordinatesAreRejectedBeforePricing(String latitude, String longitude) throws Exception {
        var body = locationRequest(false);
        setLocation((ObjectNode) body.get("sender"), latitude, longitude, null);
        var request = JSON.treeToValue(body, CreateShipmentRequest.class);
        assertThatThrownBy(() -> service.create(CUSTOMER, "invalid-pin", request))
                .isInstanceOf(jakarta.validation.ConstraintViolationException.class);
        var mvc = MockMvcBuilders.standaloneSetup(new ShipmentController(service, null, null))
                .setControllerAdvice(new ApiExceptionHandler()).build();
        mvc.perform(post("/api/v1/customer/shipments").header("Idempotency-Key", "invalid-pin")
                .contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsBytes(body)))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        verifyNoInteractions(pricing);
    }

    private static ObjectNode locationRequest(boolean counter) {
        return JSON.valueToTree(request(counter ? PickupMethod.DROP_OFF : PickupMethod.HOME_PICKUP, PaymentMethod.CASH));
    }

    private static void setLocation(ObjectNode contact, String latitude, String longitude, String note) {
        contact.put("latitude", new BigDecimal(latitude));
        if (longitude != null) contact.put("longitude", new BigDecimal(longitude));
        if (note != null) contact.put("addressNote", note);
    }

    /** Equivalent normalized payloads replay before calling unavailable external dependencies. */
    @Test void Test_create_008() {
        var base = request(PickupMethod.DROP_OFF, PaymentMethod.CASH);
        var first = service.create(CUSTOMER, "replay", base);
        var stored = saved();
        when(shipments.findByCreationRequestScopeAndCreationRequestKey("customer:1", "replay"))
                .thenReturn(Optional.of(stored));
        reset(pricing, warehouses);
        var equivalent = new CreateShipmentRequest(new Contact("Sender", "0900000000", "Origin"),
                base.recipient(), new Parcel(BigDecimal.ONE, new BigDecimal("10.00"), BigDecimal.TEN, BigDecimal.TEN),
                List.of(new Item("Book", "Books", 2, new BigDecimal("100000.00"), " "), base.items().get(1)),
                base.pickupMethod(), 101, base.paymentMethod(), new BigDecimal("25000.00"), "Fragile");
        assertThatCode(() -> assertThat(service.create(CUSTOMER, "replay", equivalent)).isEqualTo(first))
                .doesNotThrowAnyException();
        verifyNoInteractions(pricing, warehouses);
        verify(shipments, times(1)).saveAndFlush(any());
        assertThat(stored.getCreationRequestHash()).matches("[a-f0-9]{64}").isNotEqualTo("0".repeat(64));
    }

    /** A changed business payload with an existing key is rejected rather than silently replayed. */
    @Test void Test_create_009() {
        var base = request(PickupMethod.HOME_PICKUP, PaymentMethod.CASH);
        service.create(CUSTOMER, "conflict", base);
        var stored = saved();
        when(shipments.findByCreationRequestScopeAndCreationRequestKey("customer:1", "conflict"))
                .thenReturn(Optional.of(stored));
        var changed = new CreateShipmentRequest(base.sender(), base.recipient(), base.parcel(), base.items(),
                base.pickupMethod(), null, base.paymentMethod(), FEE, "Changed note");
        clearInvocations(pricing);
        assertThatThrownBy(() -> service.create(CUSTOMER, "conflict", changed))
                .isInstanceOfSatisfying(ShipmentCreationException.class,
                        error -> assertThat(error.code()).isEqualTo(ShipmentCreationException.Code.IDEMPOTENCY_CONFLICT));
        verifyNoInteractions(pricing);
        verify(shipments, times(1)).saveAndFlush(any());
    }

    private DataIntegrityViolationException duplicate(String constraint) {
        return new DataIntegrityViolationException("Duplicate", new SQLException(
                "Duplicate entry for key 'shipments." + constraint + "'", "23000", 1062));
    }

    /** A tracking collision retries with a new code while Pricing is verified only once. */
    @Test void Test_create_010() {
        when(shipments.saveAndFlush(any())).thenThrow(duplicate("uq_shipments_tracking"))
                .thenAnswer(call -> call.getArgument(0));
        when(codes.generate()).thenReturn("DC-COLLISION", "DC-NEW");
        assertThatCode(() -> assertThat(service.create(CUSTOMER, "tracking",
                request(PickupMethod.HOME_PICKUP, PaymentMethod.CASH)).trackingCode()).isEqualTo("DC-NEW"))
                .doesNotThrowAnyException();
        verify(pricing, times(1)).quote(any());
        verify(shipments, times(2)).saveAndFlush(any());
    }

    /** Persistent tracking collisions stop after three attempts without retrying arbitrary integrity errors. */
    @Test void Test_create_011() {
        when(shipments.saveAndFlush(any())).thenThrow(duplicate("uq_shipments_tracking"));
        assertThatThrownBy(() -> service.create(CUSTOMER, "tracking", request(PickupMethod.HOME_PICKUP, PaymentMethod.CASH)))
                .isInstanceOfSatisfying(ShipmentCreationException.class,
                        error -> assertThat(error.code()).isEqualTo(ShipmentCreationException.Code.TRACKING_UNAVAILABLE));
        verify(shipments, times(3)).saveAndFlush(any());
        reset(shipments);
        var failure = new DataIntegrityViolationException("Foreign key failed");
        when(shipments.saveAndFlush(any())).thenThrow(failure);
        assertThatThrownBy(() -> service.create(CUSTOMER, "other-error", request(PickupMethod.HOME_PICKUP, PaymentMethod.CASH)))
                .isSameAs(failure);
        verify(shipments, times(1)).saveAndFlush(any());
    }

    /** An idempotency race reads the winner after the losing write has failed. */
    @Test void Test_create_012() {
        var base = request(PickupMethod.HOME_PICKUP, PaymentMethod.CASH);
        var first = service.create(CUSTOMER, "race", base);
        var winner = saved();
        reset(shipments);
        when(shipments.findByCreationRequestScopeAndCreationRequestKey("customer:1", "race"))
                .thenReturn(Optional.empty(), Optional.of(winner));
        when(shipments.saveAndFlush(any())).thenThrow(duplicate("uq_shipments_creation_request"));
        assertThatCode(() -> assertThat(service.create(CUSTOMER, "race", base)).isEqualTo(first))
                .doesNotThrowAnyException();
        verify(shipments, times(1)).saveAndFlush(any());
    }

    /** Invalid dependency money must never be returned as a valid reconfirmable VND fee. */
    @Test void Test_create_013() {
        for (var quote : List.of(new FeeQuote(new BigDecimal("25000.5"), "VND", NOW),
                new FeeQuote(new BigDecimal("-1"), "VND", NOW),
                new FeeQuote(FEE, "USD", NOW), new FeeQuote(new BigDecimal("10000000000000"), "VND", NOW))) {
            when(pricing.quote(any())).thenReturn(quote);
            assertThatThrownBy(() -> service.create(CUSTOMER, "invalid-quote", request(PickupMethod.HOME_PICKUP, PaymentMethod.CASH)))
                    .isInstanceOfSatisfying(IntegrationException.class,
                            error -> assertThat(error.kind()).isEqualTo(IntegrationException.Kind.INVALID_RESPONSE));
        }
        verify(shipments, never()).saveAndFlush(any());
    }

    /** Replay refuses a record owned by another customer even if a repository scope is inconsistent. */
    @Test void Test_create_014() {
        var base = request(PickupMethod.HOME_PICKUP, PaymentMethod.CASH);
        service.create(new CustomerPrincipal(2, 0), "ownership", base);
        var other = saved();
        when(shipments.findByCreationRequestScopeAndCreationRequestKey("customer:1", "ownership"))
                .thenReturn(Optional.of(other));
        assertThatThrownBy(() -> service.create(CUSTOMER, "ownership", base))
                .isInstanceOfSatisfying(ShipmentCreationException.class,
                        error -> assertThat(error.code()).isEqualTo(ShipmentCreationException.Code.IDEMPOTENCY_CONFLICT));
        verify(shipments, times(1)).saveAndFlush(any());
    }
}
