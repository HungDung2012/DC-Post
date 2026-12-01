package com.dcpost.customer.integration.vnpay;

import com.dcpost.customer.common.exception.BusinessException;
import org.springframework.http.HttpStatus;

public class VnPayException extends BusinessException {
    public enum Code { VNPAY_UNAVAILABLE, VNPAY_AMOUNT_UNSUPPORTED }
    private final Code code;
    public VnPayException(Code code) { super(code.name()); this.code = code; }
    @Override public String errorCode() { return code.name(); }
    @Override public HttpStatus status() { return code == Code.VNPAY_UNAVAILABLE ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.CONFLICT; }
    @Override public String safeDetail() {
        return code == Code.VNPAY_UNAVAILABLE ? "Thanh toán VNPay hiện chưa khả dụng" : "Số tiền không được VNPay hỗ trợ";
    }
}
