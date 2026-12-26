package com.dcpost.customer.common.exception;

import org.springframework.http.HttpStatus;

/** A business rejection with a stable code and a deliberately public, safe explanation. */
public abstract class BusinessException extends RuntimeException {
    protected BusinessException(String code) { super(code); }
    public abstract HttpStatus status();
    public abstract String errorCode();
    public abstract String safeDetail();
}
