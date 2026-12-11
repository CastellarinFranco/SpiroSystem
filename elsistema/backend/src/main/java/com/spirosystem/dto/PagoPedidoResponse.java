package com.spirosystem.dto;

import com.spirosystem.enums.MedioPago;
import com.spirosystem.enums.TipoPago;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/**
 * Respuesta de un pago activo junto con el resumen financiero actualizado del pedido padre.
 */
public record PagoPedidoResponse(
        Long id,
        Long pedidoId,
        TipoPago tipo,
        BigDecimal monto,
        MedioPago medioPago,
        LocalDate fechaPago,
        String observacion,
        BigDecimal pedidoMontoPagado,
        BigDecimal pedidoSaldoPendiente,
        MedioPago pedidoMedioPago,
        LocalDate pedidoFechaSaldado,
        Instant createdAt
) {
}
