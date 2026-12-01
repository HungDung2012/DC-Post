package com.dcpost.customer.integration.vnpay;

import com.dcpost.customer.integration.config.IntegrationProperties;
import com.fasterxml.jackson.core.JsonFactory;
import com.fasterxml.jackson.core.StreamReadFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.DeserializationFeature;
import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.time.format.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.Flow;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Component;

/** Authenticated querydr transport only; callers decide financial state from verified facts. */
@Component
@EnableConfigurationProperties(VnPayQueryProperties.class)
public class VnPayQueryHttpAdapter implements VnPayQueryClient {
    private static final int MAX_BODY = 65536;
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("uuuuMMddHHmmss").withResolverStyle(ResolverStyle.STRICT);
    private static final String[] RESPONSE_FIELDS = ("ResponseId Command ResponseCode Message TmnCode TxnRef Amount BankCode PayDate TransactionNo TransactionType TransactionStatus OrderInfo PromotionCode PromotionAmount").split(" ");
    private final VnPayProperties properties;
    private final VnPayQueryProperties queryProperties;
    private final IntegrationProperties integration;
    private final Clock clock;
    private final HttpClient http;
    private final ObjectMapper json = new ObjectMapper(JsonFactory.builder().enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION).build())
        .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);

    public VnPayQueryHttpAdapter(VnPayProperties properties, VnPayQueryProperties queryProperties, IntegrationProperties integration, Clock clock) {
        this.properties = properties; this.queryProperties = queryProperties; this.integration = integration; this.clock = clock;
        this.http = HttpClient.newBuilder().connectTimeout(integration.connectTimeout()).followRedirects(HttpClient.Redirect.NEVER).build();
    }

    @Override public QueryResult query(QueryRequest request) {
        try {
            URI target = target();
            if (properties.tmnCode() == null || !properties.tmnCode().matches("[A-Za-z0-9]{8}")
                    || properties.hashSecret() == null || properties.hashSecret().isBlank()
                    || request == null || !properties.tmnCode().equals(request.merchantCode())) throw new IllegalArgumentException();
            String reference = field(request.reference(), 100);
            String originalDate = field(request.providerCreatedDate(), 14);
            parseDate(originalDate);
            String ip = queryProperties.queryIp() == null || queryProperties.queryIp().isBlank() ? "127.0.0.1" : queryProperties.queryIp();
            if (!ip.matches("[0-9a-fA-F:.]{1,45}")) throw new IllegalArgumentException();
            Map<String, String> fields = new LinkedHashMap<>();
            fields.put("vnp_RequestId", UUID.randomUUID().toString().replace("-", ""));
            fields.put("vnp_Version", "2.1.0"); fields.put("vnp_Command", "querydr");
            fields.put("vnp_TmnCode", request.merchantCode()); fields.put("vnp_TxnRef", reference);
            fields.put("vnp_TransactionDate", originalDate); fields.put("vnp_CreateDate", DATE.format(clock.instant().atZone(ZONE)));
            fields.put("vnp_IpAddr", ip); fields.put("vnp_OrderInfo", "Query " + reference);
            String canonical = String.join("|", fields.values());
            if (request.providerTransactionId() != null && !request.providerTransactionId().isBlank())
                fields.put("vnp_TransactionNo", field(request.providerTransactionId(), 100));
            fields.put("vnp_SecureHash", HexFormat.of().formatHex(hmac(canonical)));
            HttpRequest outbound = HttpRequest.newBuilder(target).timeout(integration.readTimeout())
                .header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofByteArray(json.writeValueAsBytes(fields))).build();
            var pending = http.sendAsync(outbound, ignored -> new BoundedSubscriber());
            HttpResponse<byte[]> response;
            try { response = pending.get(integration.readTimeout().toMillis(), TimeUnit.MILLISECONDS); }
            catch (Exception e) { pending.cancel(true); throw e; }
            if (response.statusCode() != 200) throw new IllegalArgumentException();
            JsonNode root = json.readTree(response.body());
            if (root == null || !root.isObject()) throw new IllegalArgumentException();
            var iterator = root.fields();
            while (iterator.hasNext()) if (!iterator.next().getValue().isTextual()) throw new IllegalArgumentException();
            String signature = value(root, "SecureHash");
            if (!signature.matches("[a-fA-F0-9]{128}")) throw new IllegalArgumentException();
            List<String> values = new ArrayList<>();
            for (String name : RESPONSE_FIELDS) values.add(value(root, name));
            if (!MessageDigest.isEqual(hmac(String.join("|", values)), HexFormat.of().parseHex(signature))) throw new IllegalArgumentException();
            // No response field is trusted until the fixed PIPE checksum has been verified.
            if (!"querydr".equals(value(root, "Command")) || !reference.equals(value(root, "TxnRef"))
                    || !request.merchantCode().equals(value(root, "TmnCode"))) throw new IllegalArgumentException();
            String amount = value(root, "Amount");
            if (!amount.matches("[0-9]{1,12}")) throw new IllegalArgumentException();
            BigDecimal vnd = new BigDecimal(amount).movePointLeft(2);
            if (vnd.stripTrailingZeros().scale() > 0) throw new IllegalArgumentException();
            String code = value(root, "ResponseCode"), type = value(root, "TransactionType"), status = value(root, "TransactionStatus");
            if (!code.matches("[0-9]{2}") || !type.matches("[0-9]{2}") || !status.matches("[0-9]{2}")) throw new IllegalArgumentException();
            String payDate = value(root, "PayDate");
            Instant paidAt = payDate.isEmpty() ? null : parseDate(payDate);
            String transaction = value(root, "TransactionNo");
            if (!transaction.isEmpty()) field(transaction, 100);
            return new QueryResult(reference, request.merchantCode(), vnd, code, type, status, transaction.isEmpty() ? null : transaction, paidAt);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt(); throw unavailable();
        } catch (Exception e) { throw unavailable(); }
    }
    private URI target() {
        URI uri = URI.create(queryProperties.apiUrl());
        boolean secure = "https".equalsIgnoreCase(uri.getScheme());
        boolean local = "http".equalsIgnoreCase(uri.getScheme()) && Set.of("127.0.0.1", "[::1]", "::1").contains(uri.getHost());
        if ((!secure && !local) || uri.getHost() == null || uri.getUserInfo() != null || uri.getQuery() != null || uri.getFragment() != null) throw new IllegalArgumentException();
        return uri;
    }
    private static String field(String value, int max) {
        if (value == null || value.isBlank() || value.length() > max || value.indexOf('|') >= 0 || value.chars().anyMatch(Character::isISOControl)) throw new IllegalArgumentException();
        return value;
    }
    private static Instant parseDate(String date) {
        if (!date.matches("[0-9]{14}")) throw new IllegalArgumentException();
        return LocalDateTime.parse(date, DATE).atZone(ZONE).toInstant();
    }
    private static String value(JsonNode node, String name) { return node.path("vnp_" + name).asText(""); }
    private byte[] hmac(String value) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA512");
        mac.init(new SecretKeySpec(properties.hashSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
        return mac.doFinal(value.getBytes(StandardCharsets.UTF_8));
    }
    private static VnPayException unavailable() { return new VnPayException(VnPayException.Code.VNPAY_UNAVAILABLE); }
    private static final class BoundedSubscriber implements HttpResponse.BodySubscriber<byte[]> {
        private final HttpResponse.BodySubscriber<byte[]> delegate = HttpResponse.BodySubscribers.ofByteArray();
        private Flow.Subscription subscription;
        private int size;
        public CompletionStage<byte[]> getBody() { return delegate.getBody(); }
        public void onSubscribe(Flow.Subscription subscription) { this.subscription = subscription; delegate.onSubscribe(subscription); }
        public void onNext(List<ByteBuffer> buffers) {
            for (ByteBuffer buffer : buffers) {
                if (buffer.remaining() > MAX_BODY - size) {
                    subscription.cancel(); delegate.onError(new IOException("Invalid provider response")); return;
                }
                size += buffer.remaining();
            }
            delegate.onNext(buffers);
        }
        public void onError(Throwable error) { delegate.onError(error); }
        public void onComplete() { delegate.onComplete(); }
    }
}
