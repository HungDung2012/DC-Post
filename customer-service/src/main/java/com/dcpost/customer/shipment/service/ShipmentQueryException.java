package com.dcpost.customer.shipment.service;

import com.dcpost.customer.common.exception.BusinessException;
import org.springframework.http.HttpStatus;

public class ShipmentQueryException extends BusinessException {
    public enum Code { SHIPMENT_NOT_FOUND, INVALID_SHIPMENT_QUERY, FILTER_UNAVAILABLE }
    private final Code code;
    public ShipmentQueryException(Code code) { super(code.name()); this.code = code; }
    public Code code() { return code; }
    @Override public HttpStatus status() { return code == Code.SHIPMENT_NOT_FOUND ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST; }
    @Override public String errorCode() { return code.name(); }
    @Override public String safeDetail() {
        return switch (code) {
            case SHIPMENT_NOT_FOUND -> "Không tìm thấy vận đơn";
            case INVALID_SHIPMENT_QUERY -> "Tham số tìm kiếm hoặc phân trang không hợp lệ";
            case FILTER_UNAVAILABLE -> "Bộ lọc này chưa khả dụng với dữ liệu tích hợp hiện tại";
        };
    }
}
