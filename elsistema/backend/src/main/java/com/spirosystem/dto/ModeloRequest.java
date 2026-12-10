package com.spirosystem.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.net.URI;

/**
 * Payload de entrada para crear o actualizar una ficha de modelo 3D (solo nombre obligatorio).
 */
public record ModeloRequest(
        @NotBlank(message = "El nombre del modelo es obligatorio")
        @Size(max = 120, message = "El nombre no puede superar los 120 caracteres")
        String nombre,

        @Size(max = 60, message = "La categoria no puede superar los 60 caracteres")
        String categoria,

        @Size(max = 500, message = "La URL de origen no puede superar los 500 caracteres")
        String urlOrigen,

        @Size(max = 500, message = "La ruta de archivo local no puede superar los 500 caracteres")
        String rutaArchivoLocal,

        @Size(max = 500, message = "La URL de publicidad en Drive no puede superar los 500 caracteres")
        String urlPublicidadDrive,

        String notasTecnicas
) {

    @AssertTrue(message = "La URL de origen debe comenzar con http:// o https://")
    public boolean isUrlOrigenValida() {
        return isOptionalHttpUrl(urlOrigen);
    }

    @AssertTrue(message = "La URL de publicidad en Drive debe comenzar con http:// o https://")
    public boolean isUrlPublicidadDriveValida() {
        return isOptionalHttpUrl(urlPublicidadDrive);
    }

    private static boolean isOptionalHttpUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.isBlank()) {
            return true;
        }
        String trimmed = rawUrl.trim();
        try {
            URI uri = URI.create(trimmed);
            String scheme = uri.getScheme();
            return scheme != null
                    && (scheme.equalsIgnoreCase("http") || scheme.equalsIgnoreCase("https"))
                    && uri.getHost() != null
                    && !uri.getHost().isBlank();
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }
}
