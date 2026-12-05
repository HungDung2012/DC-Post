package com.dcpost.customer.common.exception;

import jakarta.validation.ConstraintViolationException;
import jakarta.servlet.http.HttpServletRequest;
import com.dcpost.customer.common.web.ApiProblems;
import com.dcpost.customer.integration.common.IntegrationException;
import com.dcpost.customer.shipment.service.ShipmentCreationException;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
public class ApiExceptionHandler extends ResponseEntityExceptionHandler {
    @ExceptionHandler(BusinessException.class)
    ProblemDetail businessFailure(BusinessException exception, HttpServletRequest request) {
        return ApiProblems.create(request, exception.status(), exception.errorCode(), exception.safeDetail());
    }

    @ExceptionHandler(ShipmentCreationException.class)
    ProblemDetail shipmentCreation(ShipmentCreationException exception, HttpServletRequest request) {
        var status = switch (exception.code()) {
            case INVALID_SHIPMENT -> HttpStatus.BAD_REQUEST;
            case FEE_CHANGED, IDEMPOTENCY_CONFLICT -> HttpStatus.CONFLICT;
            case TRACKING_UNAVAILABLE -> HttpStatus.SERVICE_UNAVAILABLE;
        };
        var detail = switch (exception.code()) {
            case INVALID_SHIPMENT -> "Thông tin vận đơn, bưu cục hoặc khóa yêu cầu không hợp lệ";
            case FEE_CHANGED -> "Phí vận chuyển đã thay đổi. Vui lòng kiểm tra và xác nhận lại";
            case IDEMPOTENCY_CONFLICT -> "Khóa yêu cầu đã được sử dụng với nội dung khác";
            case TRACKING_UNAVAILABLE -> "Chưa thể tạo mã vận đơn. Vui lòng thử lại với cùng khóa yêu cầu";
        };
        var problem = ApiProblems.create(request, status, exception.code().name(), detail);
        if (exception.currentFee() != null) problem.setProperty("currentFee", exception.currentFee());
        return problem;
    }

    @ExceptionHandler(IntegrationException.class)
    ProblemDetail integrationFailure(IntegrationException exception, HttpServletRequest request) {
        var status = switch (exception.kind()) {
            case INVALID_RESPONSE, UNAUTHORIZED -> HttpStatus.BAD_GATEWAY;
            default -> HttpStatus.SERVICE_UNAVAILABLE;
        };
        return ApiProblems.create(request, status, "EXTERNAL_" + exception.kind().name(),
                "Chưa thể xác minh thông tin từ dịch vụ liên quan. Vui lòng thử lại sau");
    }

    @ExceptionHandler(PasswordMismatchException.class)
    ProblemDetail passwordMismatch(PasswordMismatchException exception, HttpServletRequest request) {
        return ApiProblems.create(request, HttpStatus.BAD_REQUEST, "CURRENT_PASSWORD_INVALID", exception.getMessage());
    }
    @ExceptionHandler(org.springframework.security.core.AuthenticationException.class)
    ProblemDetail unauthenticated(HttpServletRequest request) {
        return ApiProblems.create(request, HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Thông tin đăng nhập hoặc phiên không hợp lệ");
    }

    @ExceptionHandler(AccountConflictException.class)
    ProblemDetail accountConflict(AccountConflictException exception, HttpServletRequest request) {
        return ApiProblems.create(request, HttpStatus.CONFLICT, "ACCOUNT_CONFLICT", exception.getMessage());
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException exception,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        Map<String, String> errors = new LinkedHashMap<>();
        exception.getBindingResult().getFieldErrors()
                .forEach(error -> errors.putIfAbsent(error.getField(), error.getDefaultMessage()));
        return new ResponseEntity<>(validationProblem(errors, ((ServletWebRequest) request).getRequest()), headers, status);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    ProblemDetail invalidInput(ConstraintViolationException exception, HttpServletRequest request) {
        Map<String, String> errors = new LinkedHashMap<>();
        exception.getConstraintViolations().forEach(violation ->
                errors.putIfAbsent(violation.getPropertyPath().toString(), violation.getMessage()));
        return validationProblem(errors, request);
    }

    private ProblemDetail validationProblem(Map<String, String> errors, HttpServletRequest request) {
        var problem = ApiProblems.create(request, HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", "Dữ liệu không hợp lệ");
        problem.setProperty("fieldErrors", errors);
        return problem;
    }

    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception exception, Object body,
            HttpHeaders headers, HttpStatusCode statusCode, WebRequest request) {
        var status = HttpStatus.valueOf(statusCode.value());
        var code = switch (status) {
            case BAD_REQUEST -> "INVALID_REQUEST";
            case NOT_FOUND -> "RESOURCE_NOT_FOUND";
            case METHOD_NOT_ALLOWED -> "METHOD_NOT_ALLOWED";
            case UNSUPPORTED_MEDIA_TYPE -> "UNSUPPORTED_MEDIA_TYPE";
            case NOT_ACCEPTABLE -> "NOT_ACCEPTABLE";
            default -> status.is5xxServerError() ? "INTERNAL_ERROR" : "REQUEST_REJECTED";
        };
        var detail = status.is5xxServerError() ? "Chưa thể xử lý yêu cầu. Vui lòng thử lại sau"
                : "Định dạng hoặc phương thức yêu cầu không được hỗ trợ";
        return new ResponseEntity<>(ApiProblems.create(((ServletWebRequest) request).getRequest(), status, code, detail), headers, status);
    }

    @ExceptionHandler(AccessDeniedException.class)
    ProblemDetail forbidden(HttpServletRequest request) {
        return ApiProblems.create(request, HttpStatus.FORBIDDEN, "FORBIDDEN", "Yêu cầu không được phép");
    }

    @ExceptionHandler(Exception.class)
    ProblemDetail unexpectedFailure(HttpServletRequest request) {
        return ApiProblems.create(request, HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR",
                "Chưa thể xử lý yêu cầu. Vui lòng thử lại sau");
    }
}
