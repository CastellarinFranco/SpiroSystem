package com.spirosystem.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;
import java.util.Map;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiErrorResponse(
        Instant timestamp,
        int status,
        String code,
        String message,
        Map<String, String> details,
        String confirmationField,
        Boolean requiresExceptionConfirmation
) {
    public static ApiErrorResponse of(int status, String code, String message) {
        return new ApiErrorResponse(Instant.now(), status, code, message, null, null, null);
    }

    public static ApiErrorResponse withDetails(int status, String code, String message, Map<String, String> details) {
        return new ApiErrorResponse(Instant.now(), status, code, message, details, null, null);
    }

    public static ApiErrorResponse businessRule(int status, String code, String message, String confirmationField) {
        return new ApiErrorResponse(Instant.now(), status, code, message, null, confirmationField, Boolean.TRUE);
    }
}
