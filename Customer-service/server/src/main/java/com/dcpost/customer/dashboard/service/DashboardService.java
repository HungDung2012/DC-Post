package com.dcpost.customer.dashboard.service;
import com.dcpost.customer.dashboard.dto.DashboardResponse;
import com.dcpost.customer.dashboard.repository.DashboardRepository;
import java.time.*;
import java.util.stream.LongStream;
import org.springframework.stereotype.Service;
@Service
public class DashboardService {
 private static final ZoneId ZONE=ZoneId.of("Asia/Ho_Chi_Minh");
 private final DashboardRepository repository; private final Clock clock;
 private final com.dcpost.customer.integration.shipping.ShippingClient shipping;
 public DashboardService(DashboardRepository repository,Clock clock){this(repository,clock,null);}
 @org.springframework.beans.factory.annotation.Autowired
 public DashboardService(DashboardRepository repository,Clock clock,com.dcpost.customer.integration.shipping.ShippingClient shipping){this.repository=repository;this.clock=clock;this.shipping=shipping;}
 public DashboardResponse get(long customerId,int days){
  if(days!=7&&days!=30&&days!=90)throw new DashboardQueryException();
  var today=LocalDate.now(clock.withZone(ZONE)); var first=today.minusDays(days-1);
  var from=first.atStartOfDay(ZONE).toInstant();var before=today.plusDays(1).atStartOfDay(ZONE).toInstant();
  var counts=repository.createdCounts(customerId,from,before);
  var series=LongStream.range(0,days).mapToObj(i->first.plusDays(i))
    .map(date->new DashboardResponse.DailyCount(date,counts.getOrDefault(date,0L))).toList();
  com.dcpost.customer.integration.shipping.dto.ShippingMetrics metrics=null;
  if(shipping!=null) {
   try { metrics=shipping.getCustomerSummary(customerId,from,before); }
   catch(com.dcpost.customer.integration.common.IntegrationException unavailable) { /* Local metrics remain useful during dependency failures. */ }
  }
  return new DashboardResponse(ZONE.getId(),first,today,from,before,repository.count(customerId,from,before),
   repository.paidTotal(customerId,from,before),"VND",series,repository.recent(customerId,from,before),metrics==null?"UNAVAILABLE":"AVAILABLE",metrics);
 }
}
