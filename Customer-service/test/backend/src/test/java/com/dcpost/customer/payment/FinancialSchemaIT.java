package com.dcpost.customer.payment;

import java.math.BigDecimal;
import java.sql.*;
import java.util.*;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.*;
import static org.assertj.core.api.Assertions.*;

class FinancialSchemaIT {
    private static final String URL = System.getenv().getOrDefault("TEST_DB_URL",
            "jdbc:mysql://localhost:3306/customer_test?connectionTimeZone=UTC");
    private static final String USER = System.getenv().getOrDefault("TEST_DB_USERNAME", "customer_test");
    private static final String PASSWORD = System.getenv().getOrDefault("TEST_DB_PASSWORD", "customer-test-local-only");
    private Connection connection;
    private long shipmentId;

    @BeforeAll static void migrate() {
        assertThat(URL).contains("/customer_test");
        Flyway.configure().dataSource(URL, USER, PASSWORD).load().migrate();
    }

    @BeforeEach void connect() throws Exception {
        connection = DriverManager.getConnection(URL, USER, PASSWORD);
        connection.setAutoCommit(false);
        shipmentId = insert("shipments", Map.ofEntries(
                Map.entry("tracking_code", "DC" + UUID.randomUUID().toString().replace("-", "")),
                Map.entry("sender_name", "Sender"), Map.entry("sender_phone", "0900000000"), Map.entry("sender_address", "Origin"),
                Map.entry("recipient_name", "Recipient"), Map.entry("recipient_phone", "0911111111"), Map.entry("recipient_address", "Destination"),
                Map.entry("weight", 1), Map.entry("length", 10), Map.entry("width", 10), Map.entry("height", 10),
                Map.entry("shipping_fee", 25000), Map.entry("pickup_method", "DROP_OFF"), Map.entry("creation_channel", "COUNTER"),
                Map.entry("drop_off_warehouse_id", 1), Map.entry("created_by", 1), Map.entry("created_by_source", "counter"),
                Map.entry("payment_method", "VNPAY"), Map.entry("creation_request_scope", "test:financial"),
                Map.entry("creation_request_key", UUID.randomUUID().toString()), Map.entry("creation_request_hash", "0".repeat(64)),
                Map.entry("sync_status", "WAITING_PAYMENT")));
    }

    @AfterEach void rollback() throws Exception {
        if (connection != null) { try { connection.rollback(); } finally { connection.close(); } }
    }

    private void requireSchema() throws Exception {
        for (String table : List.of("payments", "refunds")) {
            try (var rs = connection.getMetaData().getTables(connection.getCatalog(), null, table, new String[]{"TABLE"})) {
                assertThat(rs.next()).as("financial migration creates " + table).isTrue();
            }
        }
    }

    private long insert(String table, Map<String, Object> values) throws Exception {
        String sql = "INSERT INTO " + table + " (" + String.join(",", values.keySet()) + ") VALUES ("
                + String.join(",", Collections.nCopies(values.size(), "?")) + ")";
        try (var s = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)) {
            int index = 1; for (Object value : values.values()) s.setObject(index++, value);
            s.executeUpdate();
            try (var rs = s.getGeneratedKeys()) { rs.next(); return rs.getLong(1); }
        }
    }

    private long payment(Map<String, Object> overrides) throws Exception {
        var values = new LinkedHashMap<String, Object>();
        values.put("shipment_id", shipmentId); values.put("amount", new BigDecimal("25000"));
        values.put("payment_method", "VNPAY"); values.put("payment_status", "PENDING");
        values.put("transaction_ref", UUID.randomUUID().toString().replace("-", ""));
        values.put("merchant_code", "TEST0001"); values.put("provider_created_date", "20261129120000");
        values.putAll(overrides); return insert("payments", values);
    }

    private long refund(long paymentId, Map<String, Object> overrides) throws Exception {
        var values = new LinkedHashMap<String, Object>();
        values.put("payment_id", paymentId); values.put("refund_amount", new BigDecimal("25000"));
        values.put("refund_status", "PENDING"); values.put("request_id", UUID.randomUUID().toString().replace("-", ""));
        values.putAll(overrides); return insert("refunds", values);
    }

    private void rejected(org.assertj.core.api.ThrowableAssert.ThrowingCallable operation, int errorCode) {
        assertThatThrownBy(operation).isInstanceOfSatisfying(SQLException.class,
                ex -> assertThat(ex.getErrorCode()).isEqualTo(errorCode));
    }

    /** Only the seven approved business tables and Flyway metadata may exist. */
    @Test void Test_migrate_001() throws Exception {
        var tables = new HashSet<String>();
        try (var rs = connection.createStatement().executeQuery(
                "SELECT table_name FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE'")) {
            while (rs.next()) tables.add(rs.getString(1));
        }
        assertThat(tables).containsExactlyInAnyOrder("users", "roles", "user_roles", "shipments", "shipment_items",
                "payments", "refunds", "flyway_schema_history");
    }

    /** Different attempts may share a shipment, but the same exact reference cannot be reused. */
    @Test void Test_payment_001() throws Exception {
        requireSchema(); payment(Map.of("transaction_ref", "RefA"));
        rejected(() -> payment(Map.of("transaction_ref", "RefA")), 1062);
        assertThat(payment(Map.of("transaction_ref", "refa"))).isPositive();
    }

    /** One business refund per payment and globally unique request identifiers prevent duplicate refunds. */
    @Test void Test_refund_001() throws Exception {
        requireSchema(); long first = payment(Map.of()); long second = payment(Map.of());
        refund(first, Map.of("request_id", "RequestA"));
        rejected(() -> refund(first, Map.of()), 1062);
        rejected(() -> refund(second, Map.of("request_id", "RequestA")), 1062);
        assertThat(refund(second, Map.of("request_id", "requesta"))).isPositive();
    }

    /** DECIMAL columns keep exact amounts; fractional or negative VND cannot be persisted. */
    @Test void Test_amount_001() throws Exception {
        requireSchema();
        for (String table : List.of("payments", "refunds")) {
            String column = table.equals("payments") ? "amount" : "refund_amount";
            try (var rs = connection.getMetaData().getColumns(connection.getCatalog(), null, table, column)) {
                assertThat(rs.next()).isTrue(); assertThat(rs.getInt("COLUMN_SIZE")).isEqualTo(15);
                assertThat(rs.getInt("DECIMAL_DIGITS")).isEqualTo(2);
            }
        }
        rejected(() -> payment(Map.of("amount", new BigDecimal("-1"))), 3819);
        rejected(() -> payment(Map.of("amount", new BigDecimal("1.50"))), 3819);
        long p = payment(Map.of("amount", new BigDecimal("9999999999999.00")));
        rejected(() -> refund(p, Map.of("refund_amount", new BigDecimal("-1"))), 3819);
        rejected(() -> refund(p, Map.of("refund_amount", new BigDecimal("1.50"))), 3819);
        try (var rs = connection.createStatement().executeQuery("SELECT amount FROM payments WHERE payment_id=" + p)) {
            assertThat(rs.next()).isTrue(); assertThat(rs.getBigDecimal(1)).isEqualByComparingTo("9999999999999");
        }
    }

    /** Database checks reject accidental external status names, while retaining all local enum states. */
    @Test void Test_status_001() throws Exception {
        requireSchema();
        for (String status : List.of("PENDING", "UNKNOWN", "PAID", "FAILED", "EXPIRED")) payment(Map.of("payment_status", status));
        for (String status : List.of("PENDING", "PROCESSING", "SUCCESS", "FAILED")) refund(payment(Map.of()), Map.of("refund_status", status));
        rejected(() -> payment(Map.of("payment_status", "SHIPPED")), 3819);
        rejected(() -> refund(payment(Map.of()), Map.of("refund_status", "PAID")), 3819);
    }

    /** Foreign keys preserve payment and refund history instead of cascading deletes. */
    @Test void Test_history_001() throws Exception {
        requireSchema(); long p = payment(Map.of()); refund(p, Map.of());
        rejected(() -> connection.createStatement().executeUpdate("DELETE FROM payments WHERE payment_id=" + p), 1451);
        rejected(() -> connection.createStatement().executeUpdate("DELETE FROM shipments WHERE shipment_id=" + shipmentId), 1451);
        rejected(() -> payment(Map.of("shipment_id", Long.MAX_VALUE)), 1452);
        rejected(() -> refund(Long.MAX_VALUE, Map.of()), 1452);
    }

    /** Original merchant/date, separate provider status and multiple request metadata entries survive storage. */
    @Test void Test_providerMetadata_001() throws Exception {
        requireSchema();
        long p = payment(Map.of("provider_transaction_id", "000123456789012", "provider_transaction_status", "00"));
        String metadata = "[{\"requestId\":\"first\",\"requestCreateDate\":\"20261129121000\"},{\"requestId\":\"second\",\"responseCode\":\"94\"}]";
        long r = refund(p, Map.of("provider_transaction_id", "000987654321012", "provider_transaction_status", "05", "request_metadata", metadata));
        try (var rs = connection.createStatement().executeQuery("SELECT p.merchant_code,p.provider_created_date,p.provider_transaction_id,r.provider_transaction_id,r.provider_transaction_status,JSON_LENGTH(r.request_metadata) FROM payments p JOIN refunds r ON r.payment_id=p.payment_id WHERE r.refund_id=" + r)) {
            assertThat(rs.next()).isTrue(); assertThat(rs.getString(1)).isEqualTo("TEST0001");
            assertThat(rs.getString(2)).isEqualTo("20261129120000");
            assertThat(rs.getString(3)).isEqualTo("000123456789012"); assertThat(rs.getString(4)).isEqualTo("000987654321012");
            assertThat(rs.getString(5)).isEqualTo("05"); assertThat(rs.getInt(6)).isEqualTo(2);
        }
    }

    /** CASH needs no invented VNPay merchant or date, and can retain an absent online reference. */
    @Test void Test_cash_001() throws Exception {
        requireSchema(); var values = new HashMap<String, Object>();
        values.put("payment_method", "CASH"); values.put("merchant_code", null);
        values.put("provider_created_date", null); values.put("transaction_ref", null);
        assertThat(payment(values)).isPositive(); assertThat(payment(values)).isPositive();
    }
}
