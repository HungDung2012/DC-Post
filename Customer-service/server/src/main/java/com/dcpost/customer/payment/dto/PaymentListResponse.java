package com.dcpost.customer.payment.dto;

import java.util.List;
import com.dcpost.customer.common.dto.PageResponse;

public record PaymentListResponse(List<PaymentSummary> items,int page,int size,long totalElements,int totalPages)
        implements PageResponse<PaymentSummary> {
    public PaymentListResponse { items=List.copyOf(items); }
}
