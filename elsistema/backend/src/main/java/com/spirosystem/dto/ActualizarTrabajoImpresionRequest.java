package com.spirosystem.dto;

import com.spirosystem.enums.EstadoTrabajo;
import com.spirosystem.enums.ResultadoBitacora;
import com.spirosystem.utils.UrlValidation;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Payload parcial para actualizar estado o datos tecnicos de un trabajo de impresion.
 */
public record ActualizarTrabajoImpresionRequest(
        EstadoTrabajo estado,

        @Size(max = 80, message = "El tipo de filamento no puede superar los 80 caracteres")
        String tipoFilamento,

        @DecimalMin(value = "0.01", message = "La cantidad de filamento debe ser mayor a cero")
        @Digits(integer = 8, fraction = 2, message = "La cantidad de filamento admite hasta 8 digitos enteros y 2 decimales")
        BigDecimal cantidadFilamentoG,

        @DecimalMin(value = "0.01", message = "Las horas de impresion deben ser mayores a cero")
        @Digits(integer = 4, fraction = 2, message = "Las horas de impresion admiten hasta 4 digitos enteros y 2 decimales")
        BigDecimal horasImpresion,

        ResultadoBitacora resultadoBitacora,
        String notasTecnicas,

        @Size(max = 500, message = "La URL de foto de resultado no puede superar los 500 caracteres")
        String urlFotoResultado,

        Instant fechaInicio,
        Instant fechaFin,
        Boolean limpiarCantidadFilamentoG,
        Boolean limpiarHorasImpresion,
        Boolean limpiarResultadoBitacora
) {

    public ActualizarTrabajoImpresionRequest(
            EstadoTrabajo estado,
            String tipoFilamento,
            BigDecimal cantidadFilamentoG,
            BigDecimal horasImpresion,
            ResultadoBitacora resultadoBitacora,
            String notasTecnicas,
            String urlFotoResultado,
            Instant fechaInicio,
            Instant fechaFin
    ) {
        this(
                estado,
                tipoFilamento,
                cantidadFilamentoG,
                horasImpresion,
                resultadoBitacora,
                notasTecnicas,
                urlFotoResultado,
                fechaInicio,
                fechaFin,
                null,
                null,
                null
        );
    }

    @AssertTrue(message = "La URL de foto de resultado debe comenzar con http:// o https://")
    public boolean isUrlFotoResultadoValida() {
        return UrlValidation.isOptionalHttpUrl(urlFotoResultado);
    }
}
