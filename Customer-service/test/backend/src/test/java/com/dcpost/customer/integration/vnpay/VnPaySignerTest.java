package com.dcpost.customer.integration.vnpay;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class VnPaySignerTest {
    private final VnPaySigner signer = new VnPaySigner();

    /** Official PAY example fields are encoded/signed against a frozen Python and Node oracle, never the signer itself. */
    @Test void Test_sign_001() throws Exception {
        var json = new ObjectMapper();
        try (var input = getClass().getResourceAsStream("/vnpay/signing-vectors.json")) {
            var fixture = json.readTree(input); String secret = fixture.path("secret").asText();
            for (var vector : fixture.path("vectors")) {
                Map<String, String> params = json.convertValue(vector.path("params"), new com.fasterxml.jackson.core.type.TypeReference<>() {});
                if (!vector.path("callback").asBoolean()) {
                    assertThat(signer.canonicalize(params)).as(vector.path("name").asText()).isEqualTo(vector.path("canonical").asText());
                    assertThat(signer.sign(params, secret)).isEqualTo(vector.path("signature").asText());
                }
                var callback = new HashMap<String, String[]>();
                params.forEach((k, v) -> { if (v != null && (vector.path("callback").asBoolean() || !v.isEmpty())) callback.put(k, new String[]{v}); });
                callback.put("vnp_SecureHash", new String[]{vector.path("signature").asText()});
                assertThat(signer.verify(callback, secret)).as(vector.path("name").asText()).isTrue();
            }
        }
    }

    /** Signature/type fields and unrelated query strings are never included in the canonical data. */
    @Test void Test_canonicalize_001() {
        assertThat(signer.canonicalize(Map.of("vnp_TxnRef", "1", "vnp_SecureHash", "ignored",
                "vnp_SecureHashType", "SHA256", "unrelated", "ignored"))).isEqualTo("vnp_TxnRef=1");
    }

    /** Invalid, tampered, missing and duplicate protocol parameters fail closed. */
    @Test void Test_verify_001() throws Exception {
        var fixture = new ObjectMapper().readTree(getClass().getResourceAsStream("/vnpay/signing-vectors.json"));
        var vector = fixture.path("vectors").get(2);
        String secret = fixture.path("secret").asText();
        var params = new HashMap<String, String[]>();
        params.put("vnp_TxnRef", new String[]{"empty1"}); params.put("vnp_SecureHash", new String[]{vector.path("signature").asText()});
        assertThat(signer.verify(params, secret)).isTrue();
        params.put("vnp_SecureHashType", new String[]{"HMACSHA512"}); params.put("ignored", new String[]{"anything"});
        assertThat(signer.verify(params, secret)).isTrue();
        params.put("vnp_TxnRef", new String[]{"tampered"}); assertThat(signer.verify(params, secret)).isFalse();
        params.put("vnp_TxnRef", new String[]{"empty1", "empty1"}); assertThat(signer.verify(params, secret)).isFalse();
        params.put("vnp_TxnRef", new String[]{"empty1"});
        params.put("vnp_SecureHash", new String[]{"bad"}); assertThat(signer.verify(params, secret)).isFalse();
        params.remove("vnp_SecureHash"); assertThat(signer.verify(params, secret)).isFalse();
        assertThat(signer.verify(params, "")).isFalse();
    }
}
