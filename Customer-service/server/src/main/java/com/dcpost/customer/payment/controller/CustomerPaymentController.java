package com.dcpost.customer.payment.controller;

import com.dcpost.customer.payment.dto.*;
import com.dcpost.customer.payment.model.PaymentStatus;
import com.dcpost.customer.payment.service.PaymentQueryService;
import com.dcpost.customer.security.CustomerPrincipal;
import com.dcpost.customer.shipment.model.PaymentMethod;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/customer/payments")
public class CustomerPaymentController {
    private final PaymentQueryService payments;
    public CustomerPaymentController(PaymentQueryService payments) { this.payments=payments; }

    @GetMapping
    @Operation(summary="List the customer's payment attempts",description="VND amounts. Sorted by createdAt DESC, paymentId DESC; page starts at zero, size is 1–100. Ownership applies before pagination and counting.")
    public PaymentListResponse list(@Parameter(hidden=true) @AuthenticationPrincipal CustomerPrincipal principal,
            @RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size,
            @RequestParam(required=false) Long shipmentId,@RequestParam(required=false) PaymentMethod paymentMethod,
            @RequestParam(required=false) PaymentStatus paymentStatus,@RequestParam(required=false) String sort) {
        return payments.list(principal.userId(),page,size,shipmentId,paymentMethod,paymentStatus,sort);
    }

    @GetMapping("/{id}")
    @Operation(summary="Read the customer's payment result",description="Reads persisted status without trusting Return URL parameters or changing payment state.")
    public PaymentSummary detail(@Parameter(hidden=true) @AuthenticationPrincipal CustomerPrincipal principal,@PathVariable long id) {
        return payments.detail(principal.userId(),id);
    }
}
