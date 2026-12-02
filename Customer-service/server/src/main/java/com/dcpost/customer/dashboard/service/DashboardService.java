package com.dcpost.customer.dashboard.service;
import com.dcpost.customer.dashboard.dto.DashboardResponse;
import com.dcpost.customer.dashboard.repository.DashboardRepository;
import java.time.*;
import java.util.stream.LongStream;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
@Service
public class DashboardService {
 private static final ZoneId ZONE=ZoneId.of("Asia/Ho_Chi_Minh");
 private final DashboardRepository repository; private final Clock clock;
 public DashboardService(DashboardRepository repository,Clock clock){this.repository=repository;this.clock=clock;}
 @Transactional(readOnly=true)
 public DashboardResponse get(long customerId,int days){
  if(days!=7&&days!=30&&days!=90)throw new DashboardQueryException();
  var today=LocalDate.now(clock.withZone(ZONE)); var first=today.minusDays(days-1);
  var from=first.atStartOfDay(ZONE).toInstant();var before=today.plusDays(1).atStartOfDay(ZONE).toInstant();
  var counts=repository.createdCounts(customerId,from,before);
  var series=LongStream.range(0,days).mapToObj(i->first.plusDays(i))
    .map(date->new DashboardResponse.DailyCount(date,counts.getOrDefault(date,0L))).toList();
  return new DashboardResponse(ZONE.getId(),first,today,from,before,repository.count(customerId,from,before),
   repository.paidTotal(customerId,from,before),"VND",series,repository.recent(customerId,from,before),"UNAVAILABLE");
 }
}
