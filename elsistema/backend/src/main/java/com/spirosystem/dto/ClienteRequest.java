package com.spirosystem.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Size;

/**
 * Payload de entrada para crear o actualizar un cliente liviano (sin DNI ni correo).
 */
public record ClienteRequest(
        @Size(max = 120, message = "El nombre completo no puede superar los 120 caracteres")
        String nombreCompleto,

        @Size(max = 80, message = "El apodo no puede superar los 80 caracteres")
        String apodo,

        @Size(max = 30, message = "El WhatsApp no puede superar los 30 caracteres")
        String whatsapp,

        @Size(max = 80, message = "El Instagram no puede superar los 80 caracteres")
        String instagram,

        String notas
) {

    @AssertTrue(message = "Debe informar al menos el nombre completo o el apodo")
    public boolean isIdentidadValida() {
        boolean tieneNombre = nombreCompleto != null && !nombreCompleto.isBlank();
        boolean tieneApodo = apodo != null && !apodo.isBlank();
        return tieneNombre || tieneApodo;
    }
}
