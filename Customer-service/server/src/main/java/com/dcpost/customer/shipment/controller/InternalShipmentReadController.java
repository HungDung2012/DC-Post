package com.dcpost.customer.shipment.controller;

import com.dcpost.customer.shipment.service.InternalShipmentReadService;
import java.util.List;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/internal/shipments")
public class InternalShipmentReadController {
    private final InternalShipmentReadService reads;
    public InternalShipmentReadController(InternalShipmentReadService reads) { this.reads = reads; }
    public record BatchRequest(List<String> trackingCodes) {}
    @GetMapping
    public InternalShipmentReadService.PageResult list(@RequestParam(required=false) String q,
            @RequestParam(defaultValue="0") int page, @RequestParam(defaultValue="20") int size,
            @RequestParam(required=false) Long customerId) { return reads.list(q, page, size, customerId); }
    @GetMapping("/by-tracking/{trackingCode}")
    public InternalShipmentReadService.Item byTracking(@PathVariable String trackingCode) { return reads.byTracking(trackingCode); }
    @PostMapping("/batch")
    public InternalShipmentReadService.BatchResult batch(@RequestBody BatchRequest request) { return reads.batch(request.trackingCodes()); }
}
