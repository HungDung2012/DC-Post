package com.dcpost.customer.payment.controller;

import com.dcpost.customer.payment.service.PaymentNotificationService;
import com.dcpost.customer.payment.service.PaymentNotificationService.Acknowledgement;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.util.Arrays;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;

@RestController
@RequestMapping("/api/v1/payments/vnpay")
public class VnPayCallbackController {
    private final PaymentNotificationService notifications;
    private final URI result;
    public VnPayCallbackController(PaymentNotificationService notifications,
            @Value("${customer.vnpay.result-url:http://localhost:5173/dashboard/payments/result}") String resultUrl,
            @Value("${customer.cors-allowed-origins}") String allowedOrigins) {
        this.notifications=notifications;
        result=URI.create(resultUrl);
        String origin=result.getScheme()+"://"+result.getRawAuthority();
        boolean allowed=Arrays.stream(allowedOrigins.split(",")).map(String::strip).anyMatch(origin::equals);
        boolean localHttp="http".equals(result.getScheme()) && java.util.Set.of("localhost","127.0.0.1","[::1]").contains(result.getHost());
        if (!allowed || !("https".equals(result.getScheme()) || localHttp) || result.getUserInfo()!=null
                || result.getQuery()!=null || result.getFragment()!=null || !"/dashboard/payments/result".equals(result.getPath()))
            throw new IllegalArgumentException("Payment result URL must use an allowed frontend origin and the fixed result path");
    }
    @GetMapping(value="/ipn", produces="application/json")
    @Operation(summary="Receive signed VNPay IPN", description="Provider signature required; HTTP 200 contains RspCode/Message acknowledgement after commit")
    public Acknowledgement ipn(@Parameter(hidden=true) HttpServletRequest request) {
        try { return notifications.receive(request.getParameterMap()); }
        catch (RuntimeException exception) { return PaymentNotificationService.ack("99"); }
    }
    @GetMapping("/return")
    @Operation(summary="Return to the fixed frontend result page", description="Navigation only; query parameters never update financial state")
    @ApiResponse(responseCode="302", description="Redirect to configured allowed frontend result page")
    public ResponseEntity<Void> returned() { return ResponseEntity.status(302).location(result).build(); }
}
