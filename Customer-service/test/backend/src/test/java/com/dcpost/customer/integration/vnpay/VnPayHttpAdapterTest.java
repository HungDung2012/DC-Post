package com.dcpost.customer.integration.vnpay;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class VnPayHttpAdapterTest {
    private static final String SECRET = "task20-public-fixture-key-not-a-merchant-secret";
    private static final String PAY = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
    private static final String RETURN = "http://localhost:18080/api/v1/payments/vnpay/return";
    private VnPayHttpAdapter adapter(String merchant, String secret, String payUrl, String returnUrl) {
        return new VnPayHttpAdapter(new VnPayProperties(merchant, secret, payUrl, returnUrl), new VnPaySigner());
    }
    private VnPayClient.PaymentRequest request(String amount) {
        return new VnPayClient.PaymentRequest("attempt1", new BigDecimal(amount), "TEST0001", "20261129120000",
                Instant.parse("2026-11-29T05:15:00Z"), "203.0.113.9");
    }

    /** Generated URL equals the frozen provider-shaped oracle including VND scale, timezone and signature. */
    @Test void Test_createPaymentUrl_001() throws Exception {
        var fixture = new ObjectMapper().readTree(getClass().getResourceAsStream("/vnpay/signing-vectors.json"));
        var vector = fixture.path("vectors").get(4);
        String url = adapter("TEST0001", SECRET, PAY, RETURN).createPaymentUrl(request("25000"));
        assertThat(url).isEqualTo(PAY + "?" + vector.path("canonical").asText() + "&vnp_SecureHash=" + vector.path("signature").asText());
        assertThat(url).doesNotContain(SECRET, "SecureHashType", "BankCode", "customerId", "hash-secret");
    }

    /** Whole VND can exceed int range, but negative/fractional amounts or over 12 wire digits are refused. */
    @Test void Test_createPaymentUrl_002() {
        var adapter = adapter("TEST0001", SECRET, PAY, RETURN);
        assertThat(adapter.createPaymentUrl(request("9999999999"))).contains("vnp_Amount=999999999900");
        for (String amount : new String[]{"-1", "25000.001", "10000000000"})
            assertThatThrownBy(() -> adapter.createPaymentUrl(request(amount))).isInstanceOf(VnPayException.class)
                    .hasMessage("VNPAY_AMOUNT_UNSUPPORTED");
    }

    /** Missing credentials, changed merchant and unsafe targets fail without exposing config or keys. */
    @Test void Test_configuration_001() {
        for (var adapter : new VnPayHttpAdapter[]{
                adapter("", "", PAY, RETURN), adapter("TEST0001", "", PAY, RETURN),
                adapter("TEST0002", SECRET, PAY, RETURN), adapter("TEST0001", SECRET, "http://provider.invalid/pay", RETURN),
                adapter("TEST0001", SECRET, PAY + "?vnp_TmnCode=injected", RETURN),
                adapter("TEST0001", SECRET, "https://name:password@provider.invalid/pay", RETURN),
                adapter("TEST0001", SECRET, PAY, "javascript:alert(1)"),
                adapter("TEST0001", SECRET, PAY, "http://public.invalid/return")}) {
            assertThatThrownBy(() -> adapter.createPaymentUrl(request("25000")))
                    .isInstanceOf(VnPayException.class).hasMessage("VNPAY_UNAVAILABLE");
        }
        assertThat(adapter("TEST0001", SECRET, PAY, RETURN).merchantCode()).isEqualTo("TEST0001");
        assertThat(new VnPayProperties("TEST0001", SECRET, PAY, RETURN).toString()).doesNotContain(SECRET);
    }
}
