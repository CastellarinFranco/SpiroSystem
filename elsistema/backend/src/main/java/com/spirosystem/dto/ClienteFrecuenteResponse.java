package com.spirosystem.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record ClienteFrecuenteResponse(
        Long clienteId,
        String clienteDisplay,
        String whatsapp,
        String instagram,
        long cantidadPedidos,
        BigDecimal montoTotalFacturado,
        BigDecimal montoTotalPagado,
        LocalDate ultimoPedido
) {
}
