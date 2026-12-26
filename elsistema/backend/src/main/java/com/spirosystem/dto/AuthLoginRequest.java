package com.spirosystem.dto;

import jakarta.validation.constraints.NotBlank;

public record AuthLoginRequest(
        @NotBlank(message = "Ingresá la clave de acceso")
        String password
) {}
