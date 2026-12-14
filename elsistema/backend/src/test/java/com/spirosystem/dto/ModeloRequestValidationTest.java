package com.spirosystem.dto;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class ModeloRequestValidationTest {

    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @Test
    void acceptsMinimalPayloadWithNombreOnlyAndFullPayloadWithHttpLinksAndWindowsPath() {
        ModeloRequest minimo = new ModeloRequest("Dragon Articulado", null, null, null, null, null);
        ModeloRequest completo = new ModeloRequest(
                "Maceta Groot",
                "Decoracion",
                "https://makerworld.com/en/models/98765",
                "D:\\Spiro\\Modelos\\Maceta Groot\\groot.stl",
                "https://drive.google.com/drive/folders/abc123",
                "Imprimir con 3 paredes y 15% relleno"
        );

        assertThat(validator.validate(minimo)).isEmpty();
        assertThat(validator.validate(completo)).isEmpty();
    }

    @Test
    void rejectsBlankNombreAndMalformedWebUrls() {
        ModeloRequest sinNombre = new ModeloRequest("   ", "Decoracion", null, null, null, null);
        ModeloRequest urlOrigenInvalida = new ModeloRequest(
                "Llavero", "Llaveros", "javascript:alert(1)", null, null, null
        );
        ModeloRequest urlDriveInvalida = new ModeloRequest(
                "Llavero", "Llaveros", null, null, "ftp://drive.example/file", null
        );
        ModeloRequest urlConGuionBajoHost = new ModeloRequest(
                "Llavero", "Llaveros", "https://mi_sitio.com/modelo", null, null, null
        );

        assertThat(validator.validate(sinNombre)).isNotEmpty();
        assertThat(validator.validate(urlOrigenInvalida))
                .extracting(ConstraintViolation::getMessage)
                .contains("La URL de origen debe comenzar con http:// o https://");
        assertThat(validator.validate(urlDriveInvalida))
                .extracting(ConstraintViolation::getMessage)
                .contains("La URL de publicidad en Drive debe comenzar con http:// o https://");
        assertThat(validator.validate(urlConGuionBajoHost))
                .extracting(ConstraintViolation::getMessage)
                .contains("La URL de origen debe comenzar con http:// o https://");
    }

    @Test
    void rejectsFieldsExceedingColumnMaxLengths() {
        ModeloRequest oversized = new ModeloRequest(
                "N".repeat(121),
                "C".repeat(61),
                "https://example.com/" + "a".repeat(490),
                "D:\\" + "p".repeat(500),
                "https://drive.google.com/" + "d".repeat(490),
                "Notas extensas permitidas"
        );

        Set<ConstraintViolation<ModeloRequest>> violations = validator.validate(oversized);

        assertThat(violations).hasSize(5);
    }
}
