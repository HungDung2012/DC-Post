package com.dcpost.customer.payment.dto;

import java.math.BigDecimal;
import jakarta.validation.constraints.*;

public record CashConfirmationRequest(
        @NotBlank @Pattern(regexp="[A-Za-z0-9][A-Za-z0-9._/-]{0,59}") String receiptReference,
        @NotNull @DecimalMin("0") @DecimalMax("9999999999999") BigDecimal amount) {}
