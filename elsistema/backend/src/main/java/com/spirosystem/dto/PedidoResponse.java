package com.spirosystem.dto;

import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.MedioPago;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record PedidoResponse(
        Long id,
        Integer numeroPedido,
        Long clienteId,
        String clienteDisplay,
        LocalDate fechaSolicitado,
        LocalDate fechaSenado,
        LocalDate fechaEstimada,
        LocalDate fechaSaldado,
        LocalDate fechaEntregado,
        BigDecimal montoSena,
        BigDecimal montoPagado,
        BigDecimal montoTotal,
        BigDecimal saldoPendiente,
        MedioPago medioPago,
        EstadoPedido estado,
        boolean excepcionSena,
        boolean excepcionPlazo,
        boolean excepcionEntrega,
        String notasExcepcion,
        String notas,
        List<PedidoProductoResponse> productos,
        Instant createdAt,
        Instant updatedAt,
        Boolean clienteActivo,
        Instant deletedAt
) {
}
