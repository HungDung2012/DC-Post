package com.dcpost.customer.shipment.service;

import com.dcpost.customer.common.exception.BusinessException;
import org.springframework.http.HttpStatus;

public class CancellationException extends BusinessException {
    public enum Code { INVALID_CANCELLATION, CANCELLATION_CONFLICT }
    private final Code code;
    public CancellationException(Code code) { super(code.name()); this.code=code; }
    @Override public String errorCode() { return code.name(); }
    @Override public HttpStatus status() { return code==Code.CANCELLATION_CONFLICT ? HttpStatus.CONFLICT : HttpStatus.BAD_REQUEST; }
    @Override public String safeDetail() {
        return code==Code.CANCELLATION_CONFLICT ? "Yêu cầu hủy đã được ghi nhận với nội dung hoặc khóa khác"
                : "Thông tin hoặc khóa yêu cầu hủy không hợp lệ";
    }
}
