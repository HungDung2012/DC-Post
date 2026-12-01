package com.dcpost.customer.refund.service;
import com.dcpost.customer.refund.dto.*;
import com.dcpost.customer.refund.repository.CustomerRefundReadRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
@Service
@Transactional(readOnly=true)
public class RefundQueryService {
 private final CustomerRefundReadRepository repository;
 public RefundQueryService(CustomerRefundReadRepository repository){this.repository=repository;}
 public RefundListResponse list(long customer,int page,int size){
  if(page<0||page>1_000_000||size<1||size>100)throw new RefundQueryException(false);
  var count=repository.count(customer);
  return new RefundListResponse(repository.list(customer,size,(long)page*size),page,size,count,(int)Math.min(Integer.MAX_VALUE,count/size+(count%size==0?0:1)));
 }
 public RefundSummary detail(long customer,long id){return repository.detail(customer,id).orElseThrow(()->new RefundQueryException(true));}
}
