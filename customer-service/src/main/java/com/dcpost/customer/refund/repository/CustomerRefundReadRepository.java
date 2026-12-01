package com.dcpost.customer.refund.repository;
import com.dcpost.customer.refund.dto.RefundSummary;
import com.dcpost.customer.refund.model.RefundStatus;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.*;
import org.springframework.stereotype.Repository;
@Repository
public class CustomerRefundReadRepository {
 private final JdbcTemplate jdbc;
 private static final String JOIN=" FROM refunds r JOIN payments p ON p.payment_id=r.payment_id JOIN shipments s ON s.shipment_id=p.shipment_id WHERE s.customer_id=?";
 private static final String SELECT="SELECT r.refund_id,r.payment_id,s.shipment_id,s.tracking_code,r.refund_amount,r.refund_status,r.created_at,r.refunded_at";
 private static final RowMapper<RefundSummary> MAPPER=(rs,n)->{
  var status=RefundStatus.valueOf(rs.getString("refund_status"));var refunded=rs.getObject("refunded_at",LocalDateTime.class);
  return new RefundSummary(rs.getLong("refund_id"),rs.getLong("payment_id"),rs.getLong("shipment_id"),rs.getString("tracking_code"),rs.getBigDecimal("refund_amount"),"VND",status,
   rs.getObject("created_at",LocalDateTime.class).toInstant(ZoneOffset.UTC),refunded==null?null:refunded.toInstant(ZoneOffset.UTC),
   status==RefundStatus.FAILED?"Refund could not be completed. Please contact support.":null);
 };
 public CustomerRefundReadRepository(JdbcTemplate jdbc){this.jdbc=jdbc;}
 public long count(long customer){return jdbc.queryForObject("SELECT COUNT(*)"+JOIN,Long.class,customer);}
 public List<RefundSummary> list(long customer,int size,long offset){return jdbc.query(SELECT+JOIN+" ORDER BY r.created_at DESC,r.refund_id DESC LIMIT ? OFFSET ?",MAPPER,customer,size,offset);}
 public Optional<RefundSummary> detail(long customer,long id){return jdbc.query(SELECT+JOIN+" AND r.refund_id=?",MAPPER,customer,id).stream().findFirst();}
}
