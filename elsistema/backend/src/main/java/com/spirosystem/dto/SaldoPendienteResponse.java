package com.spirosystem.dto;

import com.spirosystem.enums.EstadoPedido;

import java.math.BigDecimal;
import java.time.LocalDate;

public record SaldoPendienteResponse(
        Long pedidoId,
        Integer numeroPedido,
        Long clienteId,
        String clienteDisplay,
        EstadoPedido estado,
        LocalDate fechaSolicitado,
        LocalDate fechaEstimada,
        BigDecimal montoTotal,
        BigDecimal montoPagado,
        BigDecimal saldoPendiente,
        boolean aCotizar,
        boolean excepcionEntrega,
        String notasExcepcion
) {
}
