package com.dcpost.customer.payment.service;

import com.dcpost.customer.common.exception.BusinessException;
import org.springframework.http.HttpStatus;

public class PaymentException extends BusinessException {
    public enum Code { SHIPMENT_NOT_FOUND, PAYMENT_NOT_ALLOWED, PAYMENT_ALREADY_PAID, PAYMENT_RECONCILIATION_REQUIRED }
    private final Code code;
    public PaymentException(Code code) { super(code.name()); this.code = code; }
    @Override public String errorCode() { return code.name(); }
    @Override public HttpStatus status() { return code == Code.SHIPMENT_NOT_FOUND ? HttpStatus.NOT_FOUND : HttpStatus.CONFLICT; }
    @Override public String safeDetail() {
        return switch (code) {
            case SHIPMENT_NOT_FOUND -> "Không tìm thấy vận đơn";
            case PAYMENT_NOT_ALLOWED -> "Vận đơn không đủ điều kiện thanh toán VNPay";
            case PAYMENT_ALREADY_PAID -> "Vận đơn đã được thanh toán";
            case PAYMENT_RECONCILIATION_REQUIRED -> "Giao dịch đang chờ đối soát, chưa thể tạo lần thanh toán mới";
        };
    }
}
