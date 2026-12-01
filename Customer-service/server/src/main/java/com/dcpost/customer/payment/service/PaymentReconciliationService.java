package com.dcpost.customer.payment.service;
import org.springframework.stereotype.Service;
import com.dcpost.customer.integration.vnpay.VnPayQueryClient;
import org.springframework.transaction.annotation.*;
@Service
@Transactional(propagation=Propagation.NEVER)
public class PaymentReconciliationService {
    private final PaymentReconciliationStateService state;
    private final VnPayQueryClient provider;
    private final PaymentNotificationService notifications;
    public PaymentReconciliationService(PaymentReconciliationStateService state,VnPayQueryClient provider,PaymentNotificationService notifications) {
        this.state=state; this.provider=provider; this.notifications=notifications;
    }
    public void reconcile(long paymentId) {
        var claimed=state.tryClaim(paymentId);
        if (claimed.isEmpty()) return;
        var claim=claimed.get();
        VnPayQueryClient.QueryResult result;
        try { result=provider.query(claim.request()); }
        catch (RuntimeException exception) { notifications.applyQuery(claim,null); return; }
        notifications.applyQuery(claim,result);
    }
}
