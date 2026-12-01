package com.dcpost.customer.dashboard.repository;
import com.dcpost.customer.dashboard.dto.DashboardResponse.RecentShipment;
import java.math.BigDecimal;
import java.time.*;
import java.sql.Timestamp;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
@Repository
public class DashboardRepository {
 private final JdbcTemplate jdbc;
 public DashboardRepository(JdbcTemplate jdbc){this.jdbc=jdbc;}
 // DATETIME columns are stored as UTC. Bind LocalDateTime explicitly, independent of host JVM timezone.
 private Object utc(Instant instant){return LocalDateTime.ofInstant(instant,ZoneOffset.UTC);}
 public long count(long customer,Instant from,Instant before){
  return jdbc.queryForObject("SELECT COUNT(*) FROM shipments WHERE customer_id=? AND created_at>=? AND created_at<?",Long.class,customer,utc(from),utc(before));
 }
 public BigDecimal paidTotal(long customer,Instant from,Instant before){
  return jdbc.queryForObject("SELECT COALESCE(SUM(p.amount),0) FROM payments p JOIN shipments s ON s.shipment_id=p.shipment_id WHERE s.customer_id=? AND p.payment_status='PAID' AND p.paid_at>=? AND p.paid_at<?",BigDecimal.class,customer,utc(from),utc(before));
 }
 public Map<LocalDate,Long> createdCounts(long customer,Instant from,Instant before){
  Map<LocalDate,Long> result=new HashMap<>();
  jdbc.query("SELECT DATE(DATE_ADD(created_at,INTERVAL 7 HOUR)) AS day, COUNT(*) AS n FROM shipments WHERE customer_id=? AND created_at>=? AND created_at<? GROUP BY DATE(DATE_ADD(created_at,INTERVAL 7 HOUR))",rs->{result.put(rs.getDate("day").toLocalDate(),rs.getLong("n"));},customer,utc(from),utc(before));
  return result;
 }
 public List<RecentShipment> recent(long customer,Instant from,Instant before){
  return jdbc.query("SELECT shipment_id,tracking_code,recipient_name,created_at FROM shipments WHERE customer_id=? AND created_at>=? AND created_at<? ORDER BY created_at DESC,shipment_id DESC LIMIT 5",
   (rs,n)->new RecentShipment(rs.getLong("shipment_id"),rs.getString("tracking_code"),rs.getString("recipient_name"),rs.getObject("created_at",LocalDateTime.class).toInstant(ZoneOffset.UTC)),customer,utc(from),utc(before));
 }
}
