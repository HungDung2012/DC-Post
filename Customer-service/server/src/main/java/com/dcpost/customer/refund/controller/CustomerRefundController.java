package com.dcpost.customer.refund.controller;
import com.dcpost.customer.refund.dto.*;
import com.dcpost.customer.refund.service.RefundQueryService;
import com.dcpost.customer.security.CustomerPrincipal;
import io.swagger.v3.oas.annotations.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
@RestController
@RequestMapping("/api/v1/customer/refunds")
public class CustomerRefundController {
 private final RefundQueryService service;
 public CustomerRefundController(RefundQueryService service){this.service=service;}
 @GetMapping
 @Operation(summary="Read owned refund history",description="Read-only; does not initiate or retry refunds. Stable createdAt/refundId descending pagination; size 1..100.")
 public RefundListResponse list(@Parameter(hidden=true) @AuthenticationPrincipal CustomerPrincipal principal,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){return service.list(principal.userId(),page,size);}
 @GetMapping("/{id}")
 @Operation(summary="Read an owned refund",description="Missing or foreign refunds both return 404. Provider payloads are excluded.")
 public RefundSummary detail(@Parameter(hidden=true) @AuthenticationPrincipal CustomerPrincipal principal,@PathVariable long id){return service.detail(principal.userId(),id);}
}
