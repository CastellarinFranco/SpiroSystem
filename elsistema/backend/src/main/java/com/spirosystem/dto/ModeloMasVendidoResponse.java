package com.spirosystem.dto;

import java.math.BigDecimal;

public record ModeloMasVendidoResponse(
        Long modeloId,
        String nombre,
        String categoria,
        long unidadesVendidas,
        long cantidadPedidos,
        BigDecimal ingresosGenerados
) {
}
