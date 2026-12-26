package com.spirosystem.dto;

import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/**
 * Payload opcional para marcar un pedido como entregado (RN-PE-05).
 */
public record EntregarPedidoRequest(
        LocalDate fechaEntregado,
        Boolean excepcionEntrega,
        @Size(max = 2000, message = "Las notas de excepcion no pueden superar los 2000 caracteres")
        String notasExcepcion
) {
    public EntregarPedidoRequest {
        excepcionEntrega = Boolean.TRUE.equals(excepcionEntrega);
    }
}
