package com.dcpost.customer.payment.service;

import com.dcpost.customer.payment.dto.*;
import com.dcpost.customer.payment.model.PaymentStatus;
import com.dcpost.customer.payment.repository.PaymentRepository;
import com.dcpost.customer.shipment.model.PaymentMethod;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly=true)
public class PaymentQueryService {
    private final PaymentRepository payments;
    public PaymentQueryService(PaymentRepository payments) { this.payments=payments; }

    public PaymentListResponse list(long customerId,int page,int size,Long shipmentId,
            PaymentMethod method,PaymentStatus status,String sort) {
        if(page<0 || page>1_000_000 || size<1 || size>100 || sort!=null || shipmentId!=null && shipmentId<=0)
            throw new PaymentException(PaymentException.Code.INVALID_PAYMENT_QUERY);
        var result=payments.findOwned(customerId,shipmentId,method,status,PageRequest.of(page,size));
        return new PaymentListResponse(result.getContent(),page,size,result.getTotalElements(),result.getTotalPages());
    }

    public PaymentSummary detail(long customerId,long id) {
        return payments.findOwnedDetail(customerId,id).orElseThrow(()->new PaymentException(PaymentException.Code.PAYMENT_NOT_FOUND));
    }
}
