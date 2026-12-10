package com.spirosystem.dto;

import com.spirosystem.enums.EstadoProducto;

import java.math.BigDecimal;

public record PedidoProductoResponse(
        Long id,
        Long modeloId,
        String modeloNombre,
        String descripcionProducto,
        Integer cantidad,
        BigDecimal precioUnitario,
        BigDecimal subtotal,
        String rutaArchivoAjustado,
        EstadoProducto estadoProducto
) {
}
