package com.dcpost.customer.common.dto;

import java.util.List;

/** Shared pagination contract for resource-specific response DTOs. Pages are zero-based. */
public interface PageResponse<T> {
    List<T> items();
    int page();
    int size();
    long totalElements();
    int totalPages();
}
