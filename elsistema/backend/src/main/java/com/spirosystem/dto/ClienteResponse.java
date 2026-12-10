package com.spirosystem.dto;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Vista detallada de cliente activo incluyendo resumen historico de pedidos.
 */
public record ClienteResponse(
        Long id,
        String nombreCompleto,
        String apodo,
        String whatsapp,
        String instagram,
        String notas,
        long cantidadPedidos,
        BigDecimal totalGastado,
        Instant createdAt,
        Instant updatedAt
) {
}
