package com.dcpost.customer.shipment.controller;
import com.dcpost.customer.security.CustomerPrincipal;
import com.dcpost.customer.shipment.dto.ShipmentGpsResponse;
import com.dcpost.customer.shipment.service.ShipmentGpsService;
import io.swagger.v3.oas.annotations.Parameter;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
@RestController
@RequestMapping("/api/v1/customer/shipments")
public class ShipmentGpsController {
    private final ShipmentGpsService service;
    public ShipmentGpsController(ShipmentGpsService service) {this.service=service;}
    @GetMapping("/{id}/gps")
    public ResponseEntity<ShipmentGpsResponse> get(@Parameter(hidden=true) @AuthenticationPrincipal CustomerPrincipal principal,@PathVariable long id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.get(principal,id));
    }
}
