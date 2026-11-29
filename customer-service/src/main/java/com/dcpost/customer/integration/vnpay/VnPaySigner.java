package com.dcpost.customer.integration.vnpay;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.*;
import java.util.stream.Collectors;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.stereotype.Component;

@Component
public class VnPaySigner {
    public String canonicalize(Map<String, String> parameters) { return canonicalize(parameters, false); }

    private String canonicalize(Map<String, String> parameters, boolean includeEmpty) {
        return parameters.entrySet().stream()
                .filter(entry -> protocolField(entry.getKey()) && !signatureField(entry.getKey()))
                .filter(entry -> entry.getValue() != null && (includeEmpty || !entry.getValue().isEmpty()))
                .sorted(Map.Entry.comparingByKey())
                .map(entry -> encode(entry.getKey()) + "=" + encode(entry.getValue()))
                .collect(Collectors.joining("&"));
    }

    private String encode(String value) {
        // PHP urlencode used by the official 2.1.0 sample: spaces are +, * is %2A.
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("*", "%2A");
    }

    private boolean protocolField(String name) { return name != null && name.startsWith("vnp_"); }
    private boolean signatureField(String name) {
        return name.equals("vnp_SecureHash") || name.equals("vnp_SecureHashType");
    }

    public String sign(Map<String, String> parameters, String secret) {
        return HexFormat.of().formatHex(digest(canonicalize(parameters), secret));
    }

    private byte[] digest(String canonical, String secret) {
        if (secret == null || secret.isBlank()) throw new IllegalArgumentException("Signing key is required");
        try {
            Mac mac = Mac.getInstance("HmacSHA512");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA512"));
            return mac.doFinal(canonical.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC-SHA512 is unavailable");
        }
    }

    public boolean verify(Map<String, String[]> parameters, String secret) {
        if (parameters == null || secret == null || secret.isBlank()) return false;
        var values = new HashMap<String, String>();
        for (var entry : parameters.entrySet()) {
            if (!protocolField(entry.getKey())) continue;
            if (entry.getValue() == null || entry.getValue().length != 1 || entry.getValue()[0] == null) return false;
            values.put(entry.getKey(), entry.getValue()[0]);
        }
        String signature = values.get("vnp_SecureHash");
        if (signature == null || !signature.matches("[0-9a-fA-F]{128}")) return false;
        String canonical = canonicalize(values, true);
        return !canonical.isEmpty() && MessageDigest.isEqual(digest(canonical, secret), HexFormat.of().parseHex(signature));
    }
}
