package com.spirosystem.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record AuthStatusResponse(
        boolean authEnabled,
        boolean authenticated,
        Instant expiresAt
) {}
