package com.spirosystem.dto;

import com.spirosystem.enums.EstadoProducto;

import java.time.LocalDate;

public record PendienteImpresionResponse(
        Long pedidoProductoId,
        Long pedidoId,
        Integer numeroPedido,
        Long clienteId,
        String clienteDisplay,
        Long modeloId,
        String modeloNombre,
        String descripcionProducto,
        Integer cantidad,
        EstadoProducto estadoProducto,
        LocalDate fechaEstimada,
        boolean atrasado
) {
}
