package com.spirosystem.dto;

import com.spirosystem.enums.EstadoProducto;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/**
 * Linea de producto dentro de un pedido (precioUnitario y modeloId opcionales).
 */
public record PedidoProductoRequest(
        Long id,
        Long modeloId,

        @NotBlank(message = "La descripcion del producto es obligatoria")
        @Size(max = 200, message = "La descripcion no puede superar los 200 caracteres")
        String descripcionProducto,

        @NotNull(message = "La cantidad es obligatoria")
        @Positive(message = "La cantidad debe ser mayor a cero")
        @Max(value = 100000, message = "La cantidad no puede superar 100000")
        Integer cantidad,

        @DecimalMin(value = "0.00", message = "El precio unitario no puede ser negativo")
        @Digits(integer = 10, fraction = 2, message = "El monto admite hasta 10 digitos enteros y 2 decimales")
        BigDecimal precioUnitario,

        @Size(max = 500, message = "La ruta de archivo ajustado no puede superar los 500 caracteres")
        String rutaArchivoAjustado,

        EstadoProducto estadoProducto
) {
}
