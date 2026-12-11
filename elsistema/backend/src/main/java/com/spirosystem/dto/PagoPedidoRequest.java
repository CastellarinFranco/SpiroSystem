package com.spirosystem.dto;

import com.spirosystem.enums.MedioPago;
import com.spirosystem.enums.TipoPago;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Payload de alta de un pago o sena individual sobre un pedido.
 */
public record PagoPedidoRequest(
        @NotNull(message = "El tipo de pago es obligatorio")
        TipoPago tipo,

        @NotNull(message = "El monto es obligatorio")
        @DecimalMin(value = "0.01", message = "El monto del pago debe ser mayor a cero")
        @Digits(integer = 10, fraction = 2, message = "El monto admite hasta 10 digitos enteros y 2 decimales")
        BigDecimal monto,

        @NotNull(message = "El medio de pago es obligatorio")
        MedioPago medioPago,

        LocalDate fechaPago,

        @Size(max = 255, message = "La observacion no puede superar los 255 caracteres")
        String observacion
) {
}
