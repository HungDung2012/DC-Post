package com.dcpost.customer.payment.controller;

import com.dcpost.customer.payment.dto.VnPayPaymentResponse;
import com.dcpost.customer.payment.service.PaymentService;
import com.dcpost.customer.security.CustomerPrincipal;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/customer/shipments")
public class PaymentController {
    private final PaymentService payments;
    public PaymentController(PaymentService payments) { this.payments = payments; }

    @PostMapping("/{id}/payments/vnpay")
    @Operation(summary = "Tạo hoặc dùng lại payment attempt VNPay Sandbox",
            description = "Không nhận số tiền từ client. Pending quá hạn hoặc chưa rõ kết quả phải đối soát trước lần thanh toán mới.")
    public VnPayPaymentResponse create(@Parameter(hidden = true) @AuthenticationPrincipal CustomerPrincipal principal,
            @PathVariable long id, @Parameter(hidden = true) HttpServletRequest request) {
        return payments.createVnPayPayment(principal.userId(), id, request.getRemoteAddr());
    }
}
