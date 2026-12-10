package com.spirosystem.dto;

import java.time.Instant;

/**
 * Vista resumida de cliente activo para listados y selectores.
 */
public record ClienteResumenResponse(
        Long id,
        String nombreCompleto,
        String apodo,
        String whatsapp,
        String instagram,
        Instant createdAt
) {
}
