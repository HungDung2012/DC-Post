package com.dcpost.customer.shipment.service;

import com.dcpost.customer.shipment.dto.ShipmentDetailResponse.Snapshot;
import com.dcpost.customer.shipment.entity.Shipment;
import com.dcpost.customer.shipment.repository.ShipmentRepository;
import java.util.*;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Canonical local snapshots only; no integration calls or status enrichment. */
@Service
@Transactional(readOnly = true)
public class InternalShipmentReadService {
    public record Item(Long customerId, Snapshot shipment) {
        static Item from(Shipment shipment) { return new Item(shipment.getCustomerId(), Snapshot.from(shipment)); }
    }
    public record PageResult(List<Item> items, long totalElements, int totalPages, int page, int size) {}
    public record BatchResult(List<Item> items) {}
    private final ShipmentRepository repository;
    public InternalShipmentReadService(ShipmentRepository repository) { this.repository = repository; }

    public PageResult list(String q, int page, int size, Long customerId) {
        if (page < 0 || size < 1 || size > 100 || customerId != null && customerId < 1) throw invalid();
        String search = q == null ? "" : q.strip();
        Specification<Shipment> specification = (root, query, cb) -> {
            var predicates = new ArrayList<jakarta.persistence.criteria.Predicate>();
            if (customerId != null) predicates.add(cb.equal(root.get("customerId"), customerId));
            if (!search.isEmpty()) {
                String pattern = "%" + search.toLowerCase(Locale.ROOT).replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
                predicates.add(cb.or(cb.like(cb.lower(root.get("trackingCode")), pattern, '!'),
                        cb.like(cb.lower(root.get("senderName")), pattern, '!'), cb.like(root.get("senderPhone"), pattern, '!'),
                        cb.like(cb.lower(root.get("recipientName")), pattern, '!'), cb.like(root.get("recipientPhone"), pattern, '!')));
            }
            return cb.and(predicates.toArray(jakarta.persistence.criteria.Predicate[]::new));
        };
        var result = repository.findAll(specification, PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt", "id")));
        return new PageResult(result.getContent().stream().map(Item::from).toList(), result.getTotalElements(), result.getTotalPages(), page, size);
    }
    public Item byTracking(String code) {
        if (code == null || code.isBlank() || code.length() > 255) throw invalid();
        return repository.findByTrackingCode(code).map(Item::from)
                .orElseThrow(() -> new ShipmentQueryException(ShipmentQueryException.Code.SHIPMENT_NOT_FOUND));
    }
    public BatchResult batch(List<String> codes) {
        if (codes == null || codes.isEmpty() || codes.size() > 100 || codes.stream().anyMatch(code -> code == null || code.isBlank() || code.length() > 255)
                || new HashSet<>(codes).size() != codes.size()) throw invalid();
        return new BatchResult(repository.findByTrackingCodeIn(codes).stream().map(Item::from).toList());
    }
    private static ShipmentQueryException invalid() { return new ShipmentQueryException(ShipmentQueryException.Code.INVALID_SHIPMENT_QUERY); }
}
