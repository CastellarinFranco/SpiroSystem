package com.spirosystem.dto;

import com.spirosystem.enums.EstadoTrabajo;
import com.spirosystem.enums.ResultadoBitacora;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Entrada de bitacora tecnica consolidada para un modelo 3D a partir de sus trabajos de impresion.
 */
public record BitacoraModeloEntryResponse(
        Long trabajoId,
        Long pedidoId,
        Integer numeroPedido,
        Long pedidoProductoId,
        String descripcionProducto,
        String clienteDisplay,
        EstadoTrabajo estado,
        ResultadoBitacora resultadoBitacora,
        String tipoFilamento,
        BigDecimal cantidadFilamentoG,
        BigDecimal horasImpresion,
        String notasTecnicas,
        String urlFotoResultado,
        Instant fechaInicio,
        Instant fechaFin,
        Instant createdAt
) {
}
