package com.dcpost.customer.shipment;

import com.dcpost.customer.auth.dto.RegisterRequest;
import com.dcpost.customer.auth.service.*;
import com.dcpost.customer.user.repository.UserRepository;
import com.dcpost.customer.shipment.entity.Shipment;
import com.dcpost.customer.shipment.model.*;
import com.dcpost.customer.shipment.repository.ShipmentRepository;
import com.dcpost.customer.shipment.service.ShipmentSyncStateService;
import com.dcpost.customer.integration.shipping.ShippingClient;
import com.dcpost.customer.integration.shipping.dto.*;
import com.dcpost.customer.integration.common.IntegrationException;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties="customer.shipment.cancellation.enabled=false")
@ActiveProfiles("test")
@AutoConfigureMockMvc(print=org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint.NONE)
class ShipmentCancellationIT {
    @Autowired MockMvc mvc;
    @Autowired RegistrationService registration;
    @Autowired AuthService auth;
    @Autowired UserRepository users;
    @Autowired ShipmentRepository shipments;
    @Autowired ShipmentSyncStateService sync;
    @Autowired JdbcTemplate jdbc;
    @Autowired com.dcpost.customer.shipment.service.CancellationStateService cancellationState;
    @Autowired com.dcpost.customer.shipment.service.ShipmentCancellationService cancellations;
    @Autowired com.dcpost.customer.payment.repository.PaymentRepository payments;
    @Autowired com.dcpost.customer.payment.service.PaymentNotificationService notifications;
    @Autowired org.springframework.transaction.PlatformTransactionManager manager;
    @MockitoBean ShippingClient shipping;
    List<Long> ids=new ArrayList<>();
    long owner,id; String token;
    Long foreignOwner;
    @BeforeEach void setup() {
        String email=UUID.randomUUID()+"@example.invalid";
        owner=registration.register(new RegisterRequest("Cancel fixture",email,"09"+String.format("%08d",ThreadLocalRandom.current().nextInt(100000000)),"safe-password")).id();
        token=auth.login(email,"safe-password").accessToken(); id=seed(owner,PaymentMethod.CASH);
    }
    long seed(Long customer,PaymentMethod method) {
        var c=new Shipment.Contact("Cancel fixture","0900000000","Private address");
        long value=shipments.saveAndFlush(new Shipment(customer,"DC"+UUID.randomUUID().toString().replace("-",""),c,c,
                new Shipment.Parcel(BigDecimal.ONE,BigDecimal.TEN,BigDecimal.TEN,BigDecimal.TEN),new BigDecimal("25000"),
                PickupMethod.DROP_OFF,CreationChannel.COUNTER,method,1,new Shipment.Creation("test:cancel",UUID.randomUUID().toString(),"0".repeat(64),"fixture",1),null,Instant.now())).getId();
        ids.add(value);return value;
    }
    String path(long value) {return "/api/v1/customer/shipments/"+value+"/cancellations";}
    org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder request(long value,String key,String reason) {
        return post(path(value)).header("Authorization","Bearer "+token).header("Idempotency-Key",key)
                .contentType("application/json").content("{\"reason\":\""+reason+"\"}");
    }
    void setState(String status,int attempts) {jdbc.update("UPDATE shipments SET sync_status=?,sync_attempt_count=? WHERE shipment_id=?",status,attempts,id);}
    @AfterEach void cleanup(){
        for(long value:ids){jdbc.update("DELETE FROM payments WHERE shipment_id=?",value);jdbc.update("DELETE FROM shipments WHERE shipment_id=?",value);}
        users.deleteById(owner);
        if(foreignOwner!=null) users.deleteById(foreignOwner);
    }
    /** Local cancellation atomically disables unsent CASH and VNPAY submissions without external calls. */
    @Test void Test_local_001() throws Exception {
        for(long value:List.of(id,seed(owner,PaymentMethod.VNPAY))) {
            mvc.perform(request(value,"local","Changed my mind")).andExpect(status().isOk())
                    .andExpect(jsonPath("cancellationStatus").value("CONFIRMED")).andExpect(jsonPath("cancellationSource").value("LOCAL"))
                    .andExpect(jsonPath("syncStatus").value("CANCELLED")).andExpect(jsonPath("cancelledAt").isString());
            assertThat(sync.tryClaim(value,Instant.now())).isEmpty();
            assertThat(shipments.findById(value).orElseThrow().getCancelledBy()).isEqualTo(Math.toIntExact(owner));
        }
        verifyNoInteractions(shipping);
    }
    /** Replay preserves original cancellation while another key or changed reason is a conflict. */
    @Test void Test_replay_001() throws Exception {
        String first=mvc.perform(request(id,"same","Reason")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(mvc.perform(request(id,"same","Reason")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString()).isEqualTo(first);
        mvc.perform(request(id,"different","Reason")).andExpect(status().isConflict()).andExpect(jsonPath("code").value("CANCELLATION_CONFLICT"));
        mvc.perform(request(id,"same","Other reason")).andExpect(status().isConflict());
    }
    /** Foreign, guest and missing shipments share a private 404 and anonymous writes require authentication. */
    @Test void Test_owner_001() throws Exception {
        foreignOwner=registration.register(new RegisterRequest("Other fixture",UUID.randomUUID()+"@example.invalid",
                "09"+String.format("%08d",ThreadLocalRandom.current().nextInt(100000000)),"safe-password")).id();
        for(long value:List.of(seed(null,PaymentMethod.CASH),seed(foreignOwner,PaymentMethod.CASH),Long.MAX_VALUE))
            mvc.perform(request(value,"owner","Reason")).andExpect(status().isNotFound());
        mvc.perform(post(path(id))).andExpect(status().isUnauthorized());verifyNoInteractions(shipping);
    }
    /** Reason and idempotency key are required and bounded. */
    @Test void Test_validation_001() throws Exception {
        for(String reason:List.of(""," ","a".repeat(501))) mvc.perform(request(id,"valid",reason)).andExpect(status().isBadRequest());
        for(String key:List.of("","with space","k".repeat(129))) mvc.perform(request(id,key,"Reason")).andExpect(status().isBadRequest());
        mvc.perform(post(path(id)).header("Authorization","Bearer "+token).contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest());verifyNoInteractions(shipping);
    }
    /** A shipment ever claimed, including a later PENDING retry, cannot be cancelled locally. */
    @Test void Test_pending_001() throws Exception {
        for(String state:List.of("PROCESSING","UNKNOWN","PENDING","BLOCKED")) {
            long value=seed(owner,PaymentMethod.CASH);
            jdbc.update("UPDATE shipments SET sync_status=?,sync_attempt_count=1 WHERE shipment_id=?",state,value);
            mvc.perform(request(value,"defer","Reason")).andExpect(status().isOk()).andExpect(jsonPath("cancellationStatus").value("REQUESTED"))
                    .andExpect(jsonPath("cancelledAt").isEmpty());
            assertThat(sync.tryClaim(value,Instant.now())).isEmpty();
        }
        verify(shipping,never()).cancel(anyString(),anyString(),anyString());
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM refunds",Integer.class)).isZero();
    }
    /** External confirmation is issued outside a transaction after the request and uncertain-send marker commit. */
    @Test void Test_external_001() throws Exception {
        setState("SYNCED",1);
        when(shipping.cancel(anyString(),anyString(),anyString())).thenAnswer(call->{
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            assertThat(shipments.findById(id).orElseThrow().getCancellationStatus()).isEqualTo(CancellationStatus.UNKNOWN);
            assertThat(sync.tryClaim(id,Instant.now())).isEmpty();
            return new CancellationResult(OperationOutcome.CONFIRMED);
        });
        mvc.perform(request(id,"external","Reason")).andExpect(status().isOk()).andExpect(jsonPath("cancellationStatus").value("CONFIRMED"))
                .andExpect(jsonPath("cancellationSource").value("EXTERNAL")).andExpect(jsonPath("syncStatus").value("CANCELLED"));
        mvc.perform(request(id,"external","Reason")).andExpect(status().isOk());verify(shipping,times(1)).cancel(anyString(),anyString(),eq("Reason"));
    }
    /** Rejected cancellation keeps the authoritative submitted state, reason and no refund. */
    @Test void Test_external_002() throws Exception {
        setState("SYNCED",1);when(shipping.cancel(anyString(),anyString(),anyString())).thenReturn(new CancellationResult(OperationOutcome.REJECTED));
        mvc.perform(request(id,"reject","Reason")).andExpect(status().isOk()).andExpect(jsonPath("cancellationStatus").value("REJECTED"))
                .andExpect(jsonPath("syncStatus").value("SYNCED")).andExpect(jsonPath("cancelledAt").isEmpty());
        assertThat(shipments.findById(id).orElseThrow().getCancelReason()).isEqualTo("Reason");
    }
    /** Timeout retains UNKNOWN, stable key and a due reconciliation date; replay cannot resend the command. */
    @Test void Test_external_003() throws Exception {
        setState("SYNCED",1);when(shipping.cancel(anyString(),anyString(),anyString()))
                .thenThrow(new IntegrationException(IntegrationException.Kind.READ_TIMEOUT,true));
        for(int attempt=0;attempt<2;attempt++) mvc.perform(request(id,"timeout","Reason")).andExpect(status().isOk())
                .andExpect(jsonPath("cancellationStatus").value("UNKNOWN")).andExpect(jsonPath("cancelledAt").isEmpty());
        assertThat(shipments.findById(id).orElseThrow().getCancellationNextCheckAt()).isNotNull();
        verify(shipping,times(1)).cancel(anyString(),anyString(),anyString());
    }
    /** Concurrent scheduler claim and cancellation serialize; only a never-claimed shipment may become LOCAL. */
    @Test void Test_race_001() throws Exception {
        var start=new CyclicBarrier(2);var pool=Executors.newFixedThreadPool(2);
        try {
            var cancel=pool.submit(()->{start.await(10,TimeUnit.SECONDS);return mvc.perform(request(id,"race","Reason")).andReturn().getResponse().getStatus();});
            var claim=pool.submit(()->{start.await(10,TimeUnit.SECONDS);return sync.tryClaim(id,Instant.now());});
            assertThat(cancel.get(20,TimeUnit.SECONDS)).isEqualTo(200);var result=claim.get(20,TimeUnit.SECONDS);
            var s=shipments.findById(id).orElseThrow();
            if(result.isEmpty()) {assertThat(s.getCancellationStatus()).isEqualTo(CancellationStatus.CONFIRMED);assertThat(s.getSyncStatus()).isEqualTo(SyncStatus.CANCELLED);}
            else {assertThat(s.getCancellationStatus()).isEqualTo(CancellationStatus.REQUESTED);assertThat(s.getCancelledAt()).isNull();}
        } finally{pool.shutdownNow();}
    }
    /** While the cancel HTTP is blocked, replay does not issue a second mutation and reads remain unlocked. */
    @Test void Test_race_002() throws Exception {
        setState("SYNCED",1);var entered=new CountDownLatch(1);var release=new CountDownLatch(1);
        when(shipping.cancel(anyString(),anyString(),anyString())).thenAnswer(call->{entered.countDown();assertThat(release.await(10,TimeUnit.SECONDS)).isTrue();return new CancellationResult(OperationOutcome.CONFIRMED);});
        var pool=Executors.newSingleThreadExecutor();
        try {
            var first=pool.submit(()->mvc.perform(request(id,"race-http","Reason")).andReturn().getResponse().getStatus());
            assertThat(entered.await(10,TimeUnit.SECONDS)).isTrue();
            mvc.perform(request(id,"race-http","Reason")).andExpect(status().isOk()).andExpect(jsonPath("cancellationStatus").value("UNKNOWN"));
            assertThat(shipments.findById(id)).isPresent();release.countDown();assertThat(first.get(20,TimeUnit.SECONDS)).isEqualTo(200);
            verify(shipping,times(1)).cancel(anyString(),anyString(),anyString());
        } finally{release.countDown();pool.shutdownNow();}
    }
    void due() {jdbc.update("UPDATE shipments SET cancellation_next_check_at=UTC_TIMESTAMP(6)-INTERVAL 1 SECOND WHERE shipment_id=?",id);}
    void unknown() throws Exception {
        setState("SYNCED",1);when(shipping.cancel(anyString(),anyString(),anyString())).thenReturn(new CancellationResult(OperationOutcome.UNKNOWN));
        mvc.perform(request(id,"query","Reason")).andExpect(status().isOk());due();
    }
    /** A verified cancellation query can confirm after timeout without resending the cancel command. */
    @Test void Test_reconcile_001() throws Exception {
        unknown();when(shipping.findCancellation(anyString(),anyString())).thenAnswer(call->{
            assertThat(TransactionSynchronizationManager.isActualTransactionActive()).isFalse();
            return new CancellationLookup(CancellationLookup.Status.CONFIRMED);
        });
        cancellations.process(id);
        var s=shipments.findById(id).orElseThrow();assertThat(s.getCancellationStatus()).isEqualTo(CancellationStatus.CONFIRMED);
        assertThat(s.getSyncStatus()).isEqualTo(SyncStatus.CANCELLED);verify(shipping,times(1)).cancel(anyString(),anyString(),anyString());
    }
    /** A previously uncertain submission must be found before sending its first cancellation. */
    @Test void Test_reconcile_002() throws Exception {
        setState("UNKNOWN",1);when(shipping.findSubmission(anyString())).thenReturn(new SubmissionLookup(SubmissionLookup.Status.UNKNOWN));
        mvc.perform(request(id,"found","Reason")).andExpect(status().isOk()).andExpect(jsonPath("cancellationStatus").value("REQUESTED"));
        due();when(shipping.findSubmission(anyString())).thenReturn(new SubmissionLookup(SubmissionLookup.Status.FOUND));
        when(shipping.cancel(anyString(),anyString(),anyString())).thenReturn(new CancellationResult(OperationOutcome.CONFIRMED));
        cancellations.process(id);assertThat(shipments.findById(id).orElseThrow().getCancellationStatus()).isEqualTo(CancellationStatus.CONFIRMED);
        verify(shipping,times(1)).cancel(anyString(),anyString(),anyString());verify(shipping,never()).submit(any(),anyString());
    }
    /** Submission NOT_FOUND/UNSUPPORTED does not prove an in-flight request was never sent. */
    @Test void Test_reconcile_003() throws Exception {
        setState("UNKNOWN",1);when(shipping.findSubmission(anyString())).thenReturn(new SubmissionLookup(SubmissionLookup.Status.NOT_FOUND));
        mvc.perform(request(id,"not-found","Reason")).andExpect(status().isOk()).andExpect(jsonPath("cancellationStatus").value("REQUESTED"));
        due();when(shipping.findSubmission(anyString())).thenReturn(new SubmissionLookup(SubmissionLookup.Status.UNSUPPORTED));
        cancellations.process(id);assertThat(shipments.findById(id).orElseThrow().getCancelledAt()).isNull();
        verify(shipping,never()).cancel(anyString(),anyString(),anyString());verify(shipping,never()).submit(any(),anyString());
    }
    /** An adapter without authoritative cancellation lookup retains UNKNOWN and never fabricates final success. */
    @Test void Test_reconcile_004() throws Exception {
        unknown();when(shipping.findCancellation(anyString(),anyString())).thenReturn(new CancellationLookup(CancellationLookup.Status.UNSUPPORTED));
        for(int attempt=0;attempt<2;attempt++){due();cancellations.process(id);}
        assertThat(shipments.findById(id).orElseThrow().getCancellationStatus()).isEqualTo(CancellationStatus.UNKNOWN);
        verify(shipping,times(2)).findCancellation(anyString(),anyString());verify(shipping,times(1)).cancel(anyString(),anyString(),anyString());
    }
    /** A committed reconciliation lease excludes another worker while HTTP is in flight. */
    @Test void Test_reconcile_005() throws Exception {
        unknown();var entered=new CountDownLatch(1);var release=new CountDownLatch(1);
        when(shipping.findCancellation(anyString(),anyString())).thenAnswer(call->{entered.countDown();assertThat(release.await(10,TimeUnit.SECONDS)).isTrue();return new CancellationLookup(CancellationLookup.Status.CONFIRMED);});
        var pool=Executors.newSingleThreadExecutor();
        try {
            var first=pool.submit(()->cancellations.process(id));assertThat(entered.await(10,TimeUnit.SECONDS)).isTrue();
            cancellations.process(id);verify(shipping,times(1)).findCancellation(anyString(),anyString());
            release.countDown();first.get(20,TimeUnit.SECONDS);assertThat(shipments.findById(id).orElseThrow().getCancellationStatus()).isEqualTo(CancellationStatus.CONFIRMED);
        }finally{release.countDown();pool.shutdownNow();}
    }
    /** An expired old query cannot overwrite the lease/result produced by a newer worker. */
    @Test void Test_reconcile_006() throws Exception {
        unknown();var entered=new CountDownLatch(1);var release=new CountDownLatch(1);var counter=new java.util.concurrent.atomic.AtomicInteger();
        when(shipping.findCancellation(anyString(),anyString())).thenAnswer(call->{
            if(counter.incrementAndGet()==1){entered.countDown();assertThat(release.await(10,TimeUnit.SECONDS)).isTrue();return new CancellationLookup(CancellationLookup.Status.CONFIRMED);}
            return new CancellationLookup(CancellationLookup.Status.UNKNOWN);
        });
        var pool=Executors.newSingleThreadExecutor();
        try {
            var first=pool.submit(()->cancellations.process(id));assertThat(entered.await(10,TimeUnit.SECONDS)).isTrue();
            due();cancellations.process(id);release.countDown();first.get(20,TimeUnit.SECONDS);
            assertThat(shipments.findById(id).orElseThrow().getCancellationStatus()).isEqualTo(CancellationStatus.UNKNOWN);
        }finally{release.countDown();pool.shutdownNow();}
    }
    /** A definitive rejection permits a verified pending retry instead of abandoning the shipment. */
    @Test void Test_rejected_001() {
        jdbc.update("UPDATE shipments SET cancellation_status='REJECTED' WHERE shipment_id=?",id);
        assertThat(sync.candidates(Instant.now(),100)).contains(id);
        assertThat(sync.tryClaim(id,Instant.now())).isPresent();
    }
    /** Cancellation and verified PAID wait on the same shipment lock; neither order revives a cancelled shipment. */
    @Test void Test_paidRace_001() throws Exception {
        id=seed(owner,PaymentMethod.VNPAY);long shipmentId=id;
        var now=Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        var payment=payments.saveAndFlush(new com.dcpost.customer.payment.entity.Payment(id,new BigDecimal("25000"),PaymentMethod.VNPAY,
                UUID.randomUUID().toString().replace("-",""),"TEST0001","20261129120000",now.plusSeconds(900),now));
        var claim=new com.dcpost.customer.payment.service.PaymentReconciliationStateService.Claim(payment.getId(),payment.getExpiresAt(),null);
        var result=new com.dcpost.customer.integration.vnpay.VnPayQueryClient.QueryResult(payment.getTransactionRef(),"TEST0001",new BigDecimal("25000"),"00","01","00","12345",now);
        var locked=new CountDownLatch(1);var release=new CountDownLatch(1);var ready=new CountDownLatch(2);var pool=Executors.newFixedThreadPool(3);
        try {
            var holder=pool.submit(()->new org.springframework.transaction.support.TransactionTemplate(manager).execute(status->{
                shipments.findLockedById(shipmentId).orElseThrow();locked.countDown();
                try{assertThat(release.await(10,TimeUnit.SECONDS)).isTrue();}catch(InterruptedException e){throw new IllegalStateException(e);}return null;
            }));
            assertThat(locked.await(10,TimeUnit.SECONDS)).isTrue();
            var cancel=pool.submit(()->{ready.countDown();return mvc.perform(request(shipmentId,"paid-race","Reason")).andReturn().getResponse().getStatus();});
            var paid=pool.submit(()->{ready.countDown();notifications.applyQuery(claim,result);});
            assertThat(ready.await(10,TimeUnit.SECONDS)).isTrue();release.countDown();holder.get(20,TimeUnit.SECONDS);
            assertThat(cancel.get(20,TimeUnit.SECONDS)).isEqualTo(200);paid.get(20,TimeUnit.SECONDS);
            assertThat(shipments.findById(shipmentId).orElseThrow().getSyncStatus()).isEqualTo(SyncStatus.CANCELLED);
            assertThat(payments.findById(payment.getId()).orElseThrow().getStatus().name()).isEqualTo("PAID");
            assertThat(sync.tryClaim(shipmentId,Instant.now())).isEmpty();verifyNoInteractions(shipping);
        }finally{release.countDown();pool.shutdownNow();}
    }

    /** Candidate scan includes due REQUESTED/UNKNOWN only, respecting leases, terminal states and batch bounds. */
    @Test void Test_candidates_001() {
        jdbc.update("UPDATE shipments SET cancellation_status='REQUESTED',cancellation_request_key='due',cancel_reason='Reason',cancellation_next_check_at=UTC_TIMESTAMP(6)-INTERVAL 1 SECOND WHERE shipment_id=?",id);
        long future=seed(owner,PaymentMethod.CASH);
        jdbc.update("UPDATE shipments SET cancellation_status='UNKNOWN',cancellation_next_check_at=UTC_TIMESTAMP(6)+INTERVAL 1 HOUR WHERE shipment_id=?",future);
        assertThat(cancellationState.candidates(Instant.now(),100)).contains(id).doesNotContain(future);
        assertThat(cancellationState.candidates(Instant.now(),1)).hasSize(1);
        assertThatThrownBy(()->cancellationState.candidates(Instant.now(),0)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(()->cancellationState.candidates(Instant.now(),101)).isInstanceOf(IllegalArgumentException.class);
    }

}
