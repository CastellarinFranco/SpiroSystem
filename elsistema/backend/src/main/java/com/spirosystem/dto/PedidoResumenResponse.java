package com.spirosystem.dto;

import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.MedioPago;

import java.math.BigDecimal;
import java.time.LocalDate;

public record PedidoResumenResponse(
        Long id,
        Integer numeroPedido,
        Long clienteId,
        String clienteDisplay,
        LocalDate fechaSolicitado,
        LocalDate fechaEstimada,
        BigDecimal montoSena,
        BigDecimal montoPagado,
        BigDecimal montoTotal,
        BigDecimal saldoPendiente,
        MedioPago medioPago,
        EstadoPedido estado,
        boolean tieneExcepcion,
        int cantidadProductos
) {
}
