package com.dcpost.customer.payment.controller;

import com.dcpost.customer.payment.dto.*;
import com.dcpost.customer.payment.service.CashPaymentService;
import com.dcpost.customer.security.InternalApiKeyFilter.ServicePrincipal;
import jakarta.validation.Valid;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/internal/shipments")
public class InternalPaymentController {
    private final CashPaymentService payments;
    public InternalPaymentController(CashPaymentService payments) { this.payments=payments; }

    @PostMapping("/{id}/cash-confirmations")
    @Operation(summary="Confirm actual CASH collection", description="Requires CASH_PAYMENT_CONFIRM. Receipt is scoped to the authenticated service; repeated collection cannot create a second payment.")
    public CashConfirmationResponse confirm(@Parameter(hidden=true) @AuthenticationPrincipal ServicePrincipal principal,
            @PathVariable long id, @Valid @RequestBody CashConfirmationRequest request) {
        return payments.confirm(principal,id,request);
    }
}
