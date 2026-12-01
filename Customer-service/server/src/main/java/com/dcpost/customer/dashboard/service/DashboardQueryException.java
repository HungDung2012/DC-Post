package com.dcpost.customer.dashboard.service;
import com.dcpost.customer.common.exception.BusinessException;
import org.springframework.http.HttpStatus;
public class DashboardQueryException extends BusinessException {
 public DashboardQueryException(){super("INVALID_DASHBOARD_RANGE");}
 public HttpStatus status(){return HttpStatus.BAD_REQUEST;}
 public String errorCode(){return "INVALID_DASHBOARD_RANGE";}
 public String safeDetail(){return "Dashboard days must be 7, 30 or 90";}
}
