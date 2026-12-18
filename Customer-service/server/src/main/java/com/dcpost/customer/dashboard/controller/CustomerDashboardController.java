package com.dcpost.customer.dashboard.controller;
import com.dcpost.customer.dashboard.dto.DashboardResponse;
import com.dcpost.customer.dashboard.service.DashboardService;
import com.dcpost.customer.security.CustomerPrincipal;
import io.swagger.v3.oas.annotations.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
@RestController
@RequestMapping("/api/v1/customer/dashboard")
public class CustomerDashboardController {
 private final DashboardService service;
 public CustomerDashboardController(DashboardService service){this.service=service;}
 @GetMapping
 @Operation(summary="Local customer dashboard",description="7/30/90 Vietnam calendar days including today. PAID fees use paid_at; shipment totals and series use created_at. Shipping metrics unavailable; refunds not subtracted.")
 public DashboardResponse get(@Parameter(hidden=true) @AuthenticationPrincipal CustomerPrincipal principal,@RequestParam(defaultValue="30") int days){return service.get(principal.userId(),days);}
}
