package com.dcpost.customer.publicapi;
import com.dcpost.customer.common.exception.BusinessException;
import org.springframework.http.HttpStatus;
public class PublicShippingException extends BusinessException {
 private final HttpStatus status;
 public PublicShippingException(String code,int status){super(code);this.status=HttpStatus.valueOf(status);}
 @Override public HttpStatus status(){return status;}
 @Override public String errorCode(){return getMessage();}
 @Override public String safeDetail(){return switch(status){case NOT_FOUND->"Tracking information was not found";case BAD_REQUEST->"Invalid tracking code";default->"Shipping information is temporarily unavailable";};}
}
