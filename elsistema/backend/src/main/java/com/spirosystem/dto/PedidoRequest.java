package com.spirosystem.dto;

import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.MedioPago;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * Payload para alta o edicion de un pedido multi-producto.
 */
public record PedidoRequest(
        @Positive(message = "El numero de pedido debe ser positivo")
        Integer numeroPedido,

        @NotNull(message = "El cliente es obligatorio")
        Long clienteId,

        LocalDate fechaSolicitado,
        LocalDate fechaSenado,
        LocalDate fechaEstimada,

        @DecimalMin(value = "0.00", message = "La sena no puede ser negativa")
        BigDecimal montoSena,

        @DecimalMin(value = "0.00", message = "El monto pagado no puede ser negativo")
        BigDecimal montoPagado,

        @DecimalMin(value = "0.00", message = "El monto total no puede ser negativo")
        BigDecimal montoTotal,

        MedioPago medioPago,
        EstadoPedido estado,

        Boolean excepcionSena,
        Boolean excepcionPlazo,
        Boolean excepcionEntrega,
        String notasExcepcion,
        String notas,

        @NotEmpty(message = "El pedido debe incluir al menos un producto")
        List<@Valid PedidoProductoRequest> productos
) {
    public PedidoRequest {
        excepcionSena = Boolean.TRUE.equals(excepcionSena);
        excepcionPlazo = Boolean.TRUE.equals(excepcionPlazo);
        excepcionEntrega = Boolean.TRUE.equals(excepcionEntrega);
    }
}
