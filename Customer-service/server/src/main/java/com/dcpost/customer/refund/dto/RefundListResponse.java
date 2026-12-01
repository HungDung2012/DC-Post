package com.dcpost.customer.refund.dto;

import com.dcpost.customer.common.dto.PageResponse;
import java.util.List;

public record RefundListResponse(List<RefundSummary> items, int page, int size,
        long totalElements, int totalPages) implements PageResponse<RefundSummary> {
    public RefundListResponse { items = List.copyOf(items); }
}
