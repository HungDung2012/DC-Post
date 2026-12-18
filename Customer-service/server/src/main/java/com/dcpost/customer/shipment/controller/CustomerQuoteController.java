package com.dcpost.customer.shipment.controller;
import com.dcpost.customer.shipment.dto.CustomerQuoteRequest;
import com.dcpost.customer.shipment.service.CustomerQuoteService;
import com.dcpost.customer.integration.pricing.dto.FeeQuote;
import jakarta.validation.Valid;
import io.swagger.v3.oas.annotations.Operation;
import org.springframework.web.bind.annotation.*;
@RestController
@RequestMapping("/api/v1/customer/quotes")
public class CustomerQuoteController {
 private final CustomerQuoteService service;
 public CustomerQuoteController(CustomerQuoteService service){this.service=service;}
 @PostMapping
 @Operation(summary="Quote a parcel using Pricing",description="Authenticated read-only fee lookup. Does not create or reserve a shipment. Creation rechecks confirmedFee.")
 public FeeQuote quote(@Valid @RequestBody CustomerQuoteRequest request){return service.quote(request);}
}
