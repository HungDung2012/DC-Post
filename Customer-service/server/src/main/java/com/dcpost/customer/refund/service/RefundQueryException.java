package com.dcpost.customer.refund.service;
import com.dcpost.customer.common.exception.BusinessException;
import org.springframework.http.HttpStatus;
public class RefundQueryException extends BusinessException {
 private final boolean missing;
 public RefundQueryException(boolean missing){super(missing?"REFUND_NOT_FOUND":"INVALID_REFUND_QUERY");this.missing=missing;}
 public HttpStatus status(){return missing?HttpStatus.NOT_FOUND:HttpStatus.BAD_REQUEST;}
 public String errorCode(){return getMessage();}
 public String safeDetail(){return missing?"Refund not found":"Invalid refund pagination";}
}
