package com.spirosystem.dto;

import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.MedioPago;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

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
        @Digits(integer = 10, fraction = 2, message = "El monto admite hasta 10 digitos enteros y 2 decimales")
        BigDecimal montoSena,

        @DecimalMin(value = "0.00", message = "El monto pagado no puede ser negativo")
        @Digits(integer = 10, fraction = 2, message = "El monto admite hasta 10 digitos enteros y 2 decimales")
        BigDecimal montoPagado,

        @DecimalMin(value = "0.00", message = "El monto total no puede ser negativo")
        @Digits(integer = 10, fraction = 2, message = "El monto admite hasta 10 digitos enteros y 2 decimales")
        BigDecimal montoTotal,

        MedioPago medioPago,
        EstadoPedido estado,

        Boolean excepcionSena,
        Boolean excepcionPlazo,
        Boolean excepcionEntrega,
        @Size(max = 2000, message = "Las notas de excepcion no pueden superar los 2000 caracteres")
        String notasExcepcion,

        @Size(max = 2000, message = "Las notas no pueden superar los 2000 caracteres")
        String notas,

        @NotEmpty(message = "El pedido debe incluir al menos un producto")
        @Size(min = 1, max = 100, message = "El pedido debe incluir entre 1 y 100 productos")
        List<@NotNull(message = "Cada producto del pedido es obligatorio") @Valid PedidoProductoRequest> productos
) {
}
