package com.dcpost.customer.payment.service;

import com.dcpost.customer.common.exception.BusinessException;
import org.springframework.http.HttpStatus;

public class PaymentException extends BusinessException {
    public enum Code { SHIPMENT_NOT_FOUND, PAYMENT_NOT_ALLOWED, PAYMENT_ALREADY_PAID, PAYMENT_RECONCILIATION_REQUIRED, INVALID_CASH_CONFIRMATION, CASH_METHOD_MISMATCH, CASH_AMOUNT_MISMATCH, CASH_ALREADY_CONFIRMED, CASH_RECEIPT_CONFLICT, PAYMENT_NOT_FOUND, INVALID_PAYMENT_QUERY }
    private final Code code;
    public PaymentException(Code code) { super(code.name()); this.code = code; }
    @Override public String errorCode() { return code.name(); }
    @Override public HttpStatus status() { return switch(code) {
        case SHIPMENT_NOT_FOUND, PAYMENT_NOT_FOUND -> HttpStatus.NOT_FOUND;
        case INVALID_CASH_CONFIRMATION, INVALID_PAYMENT_QUERY -> HttpStatus.BAD_REQUEST;
        default -> HttpStatus.CONFLICT;
    }; }
    @Override public String safeDetail() {
        return switch (code) {
            case PAYMENT_NOT_FOUND -> "Không tìm thấy giao dịch thanh toán";
            case INVALID_PAYMENT_QUERY -> "Tham số tìm kiếm giao dịch không hợp lệ";
            case INVALID_CASH_CONFIRMATION -> "Thông tin xác nhận tiền mặt không hợp lệ";
            case CASH_METHOD_MISMATCH -> "Vận đơn không sử dụng thanh toán tiền mặt";
            case CASH_AMOUNT_MISMATCH -> "Số tiền không khớp phí vận chuyển đã xác nhận";
            case CASH_ALREADY_CONFIRMED -> "Vận đơn đã được xác nhận thu tiền";
            case CASH_RECEIPT_CONFLICT -> "Biên nhận đã được sử dụng cho giao dịch khác";
            case SHIPMENT_NOT_FOUND -> "Không tìm thấy vận đơn";
            case PAYMENT_NOT_ALLOWED -> "Vận đơn không đủ điều kiện thanh toán VNPay";
            case PAYMENT_ALREADY_PAID -> "Vận đơn đã được thanh toán";
            case PAYMENT_RECONCILIATION_REQUIRED -> "Giao dịch đang chờ đối soát, chưa thể tạo lần thanh toán mới";
        };
    }
}
