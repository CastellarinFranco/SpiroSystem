package com.spirosystem.dto;

import java.time.Instant;

/**
 * Representacion de salida de un modelo 3D activo en biblioteca.
 */
public record ModeloResponse(
        Long id,
        String nombre,
        String categoria,
        String urlOrigen,
        String rutaArchivoLocal,
        String urlPublicidadDrive,
        String notasTecnicas,
        Instant createdAt,
        Instant updatedAt
) {
}
