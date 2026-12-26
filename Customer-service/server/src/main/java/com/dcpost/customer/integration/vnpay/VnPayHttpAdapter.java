package com.dcpost.customer.integration.vnpay;

import java.net.URI;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Component;
import static com.dcpost.customer.integration.vnpay.VnPayException.Code.*;

/** PAY is a browser redirect: URL creation is local and does not call the provider. */
@Component
@EnableConfigurationProperties(VnPayProperties.class)
public class VnPayHttpAdapter implements VnPayClient {
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("yyyyMMddHHmmss")
            .withZone(ZoneId.of("Asia/Ho_Chi_Minh"));
    private final VnPayProperties properties;
    private final VnPaySigner signer;
    public VnPayHttpAdapter(VnPayProperties properties, VnPaySigner signer) {
        this.properties = properties; this.signer = signer;
    }
    @Override public String merchantCode() {
        if (properties.tmnCode() == null || !properties.tmnCode().matches("[A-Za-z0-9]{8}")
                || properties.hashSecret() == null || properties.hashSecret().isBlank()
                || !safeTarget(properties.paymentUrl(), false) || !safeTarget(properties.returnUrl(), true))
            throw new VnPayException(VNPAY_UNAVAILABLE);
        return properties.tmnCode();
    }

    private boolean safeTarget(String target, boolean allowLocalHttp) {
        try {
            URI uri = URI.create(target);
            boolean transport = "https".equalsIgnoreCase(uri.getScheme())
                    || (allowLocalHttp && "http".equalsIgnoreCase(uri.getScheme())
                        && java.util.Set.of("localhost", "127.0.0.1", "[::1]").contains(uri.getHost()));
            return transport && uri.getHost() != null && uri.getRawUserInfo() == null
                    && uri.getRawQuery() == null && uri.getRawFragment() == null;
        } catch (IllegalArgumentException | NullPointerException e) { return false; }
    }

    @Override public String createPaymentUrl(PaymentRequest request) {
        if (!merchantCode().equals(request.merchantCode())) throw new VnPayException(VNPAY_UNAVAILABLE);
        if (request.amount() == null || request.amount().signum() < 0 || request.amount().stripTrailingZeros().scale() > 0)
            throw new VnPayException(VNPAY_AMOUNT_UNSUPPORTED);
        String amount = request.amount().movePointRight(2).toBigIntegerExact().toString();
        if (amount.length() > 12) throw new VnPayException(VNPAY_AMOUNT_UNSUPPORTED);
        if (request.clientIp() == null || request.clientIp().length() > 45 || !request.clientIp().matches("[0-9a-fA-F:.]+"))
            throw new VnPayException(VNPAY_UNAVAILABLE);
        var fields = Map.ofEntries(
                Map.entry("vnp_Version", "2.1.0"), Map.entry("vnp_Command", "pay"),
                Map.entry("vnp_TmnCode", request.merchantCode()), Map.entry("vnp_Amount", amount),
                Map.entry("vnp_CurrCode", "VND"), Map.entry("vnp_TxnRef", request.reference()),
                Map.entry("vnp_OrderInfo", "Thanh toan van don " + request.reference()), Map.entry("vnp_OrderType", "other"),
                Map.entry("vnp_Locale", "vn"), Map.entry("vnp_ReturnUrl", properties.returnUrl()),
                Map.entry("vnp_IpAddr", request.clientIp()), Map.entry("vnp_CreateDate", request.providerCreatedDate()),
                Map.entry("vnp_ExpireDate", TIME.format(request.expiresAt())));
        return properties.paymentUrl() + "?" + signer.canonicalize(fields)
                + "&vnp_SecureHash=" + signer.sign(fields, properties.hashSecret());
    }
}
