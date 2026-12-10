package com.spirosystem.dto;

import java.time.LocalDate;

/**
 * Payload opcional para marcar un pedido como entregado (RN-PE-05).
 */
public record EntregarPedidoRequest(
        LocalDate fechaEntregado,
        Boolean excepcionEntrega,
        String notasExcepcion
) {
    public EntregarPedidoRequest {
        excepcionEntrega = Boolean.TRUE.equals(excepcionEntrega);
    }
}
