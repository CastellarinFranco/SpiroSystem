package com.spirosystem.dto;

import com.spirosystem.enums.EstadoTrabajo;
import com.spirosystem.enums.ResultadoBitacora;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class TrabajoImpresionRequestValidationTest {

    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @Test
    void acceptsMinimalAndFullPayloadsWithOptionalTechnicalFields() {
        TrabajoImpresionRequest minimal = new TrabajoImpresionRequest(
                10L, null, null, null, null, null, null, null, null, null
        );
        TrabajoImpresionRequest full = new TrabajoImpresionRequest(
                10L,
                EstadoTrabajo.IMPRESO,
                "PLA+ Blanco",
                new BigDecimal("125.50"),
                new BigDecimal("4.75"),
                ResultadoBitacora.BIEN,
                "Sin stringing con 205C",
                "https://drive.google.com/file/d/abc",
                Instant.parse("2026-12-10T10:00:00Z"),
                Instant.parse("2026-12-10T14:45:00Z")
        );

        assertThat(validator.validate(minimal)).isEmpty();
        assertThat(validator.validate(full)).isEmpty();
        assertThat(validator.validate(new ActualizarTrabajoImpresionRequest(
                EstadoTrabajo.PENDIENTE, null, null, null,
                ResultadoBitacora.CON_DETALLES, "Ajustar retraccion", null, null, null
        ))).isEmpty();
    }

    @Test
    void rejectsMissingProductIdNonPositiveMeasuresInvalidDigitsAndBadUrls() {
        TrabajoImpresionRequest invalid = new TrabajoImpresionRequest(
                null,
                EstadoTrabajo.PENDIENTE,
                "F".repeat(81),
                BigDecimal.ZERO,
                new BigDecimal("-1.00"),
                null,
                null,
                "ftp://bad.example/foto.jpg",
                null,
                null
        );

        Set<ConstraintViolation<TrabajoImpresionRequest>> violations = validator.validate(invalid);
        assertThat(violations).hasSize(5);

        TrabajoImpresionRequest badDigits = new TrabajoImpresionRequest(
                1L,
                EstadoTrabajo.IMPRESO,
                null,
                new BigDecimal("100000000.00"),
                new BigDecimal("10000.00"),
                null,
                null,
                null,
                null,
                null
        );
        assertThat(validator.validate(badDigits)).hasSize(2);

        ActualizarTrabajoImpresionRequest badPatch = new ActualizarTrabajoImpresionRequest(
                EstadoTrabajo.IMPRESO,
                null,
                new BigDecimal("12.345"),
                new BigDecimal("1.234"),
                null,
                null,
                "javascript:alert(1)",
                null,
                null
        );
        assertThat(validator.validate(badPatch)).hasSize(3);
    }
}
