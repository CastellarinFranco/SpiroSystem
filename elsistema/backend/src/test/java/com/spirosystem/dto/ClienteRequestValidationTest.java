package com.spirosystem.dto;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class ClienteRequestValidationTest {

    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @Test
    void acceptsValidPayloadsWithNombreOrApodoOnly() {
        ClienteRequest soloNombre = new ClienteRequest("Ana Gomez", null, null, null, null);
        ClienteRequest soloApodo = new ClienteRequest(null, "Anita", "3511112222", "@anita", "Retira por taller");

        assertThat(validator.validate(soloNombre)).isEmpty();
        assertThat(validator.validate(soloApodo)).isEmpty();
    }

    @Test
    void rejectsWhenBothNombreCompletoAndApodoAreBlank() {
        ClienteRequest ambosNulos = new ClienteRequest(null, null, "3511112222", null, null);
        ClienteRequest ambosVacios = new ClienteRequest("   ", "", null, "@anita", null);

        Set<ConstraintViolation<ClienteRequest>> violationsNulos = validator.validate(ambosNulos);
        Set<ConstraintViolation<ClienteRequest>> violationsVacios = validator.validate(ambosVacios);

        assertThat(violationsNulos)
                .extracting(ConstraintViolation::getMessage)
                .contains("Debe informar al menos el nombre completo o el apodo");
        assertThat(violationsVacios)
                .extracting(ConstraintViolation::getMessage)
                .contains("Debe informar al menos el nombre completo o el apodo");
    }

    @Test
    void rejectsFieldsExceedingColumnMaxLengths() {
        ClienteRequest oversized = new ClienteRequest(
                "A".repeat(121),
                "B".repeat(81),
                "1".repeat(31),
                "C".repeat(81),
                "Notas extensas permitidas"
        );

        Set<ConstraintViolation<ClienteRequest>> violations = validator.validate(oversized);

        assertThat(violations).hasSize(4);
    }
}
