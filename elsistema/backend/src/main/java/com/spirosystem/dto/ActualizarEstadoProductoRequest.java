package com.spirosystem.dto;

import com.spirosystem.enums.EstadoProducto;
import jakarta.validation.constraints.NotNull;

/**
 * Payload para actualizar el estado independiente de un producto del pedido (RN-PE-08).
 */
public record ActualizarEstadoProductoRequest(
        @NotNull(message = "El estado del producto es obligatorio")
        EstadoProducto estadoProducto
) {
}
