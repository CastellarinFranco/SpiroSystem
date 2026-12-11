package com.spirosystem.dto;

import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.EstadoProducto;
import com.spirosystem.enums.EstadoTrabajo;
import com.spirosystem.enums.ResultadoBitacora;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/**
 * Representacion de salida de un trabajo de impresion activo con contexto de pedido y modelo.
 */
public record TrabajoImpresionResponse(
        Long id,
        Long pedidoProductoId,
        String descripcionProducto,
        EstadoProducto estadoProducto,
        Long pedidoId,
        Integer numeroPedido,
        EstadoPedido estadoPedido,
        LocalDate fechaEstimada,
        String clienteDisplay,
        Long modeloId,
        String modeloNombre,
        EstadoTrabajo estado,
        String tipoFilamento,
        BigDecimal cantidadFilamentoG,
        BigDecimal horasImpresion,
        ResultadoBitacora resultadoBitacora,
        String notasTecnicas,
        String urlFotoResultado,
        Instant fechaInicio,
        Instant fechaFin,
        Instant createdAt,
        Instant updatedAt
) {
}
