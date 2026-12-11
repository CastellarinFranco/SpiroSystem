package com.spirosystem.dto;

import com.spirosystem.enums.MedioPago;
import com.spirosystem.enums.TipoPago;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class PagoPedidoRequestValidationTest {

    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @Test
    void acceptsValidDepositAndBalancePayloads() {
        PagoPedidoRequest valid = new PagoPedidoRequest(
                TipoPago.SENA,
                new BigDecimal("5000.00"),
                MedioPago.TRANSFERENCIA,
                LocalDate.of(2026, 12, 10),
                "Transferencia MercadoPago"
        );
        assertThat(validator.validate(valid)).isEmpty();
    }

    @Test
    void rejectsZeroOrNegativeAmountMissingFieldsAndOversizedObservation() {
        PagoPedidoRequest invalid = new PagoPedidoRequest(
                null,
                BigDecimal.ZERO,
                null,
                null,
                "X".repeat(256)
        );

        Set<ConstraintViolation<PagoPedidoRequest>> violations = validator.validate(invalid);
        assertThat(violations).hasSize(4);

        PagoPedidoRequest negative = new PagoPedidoRequest(
                TipoPago.SALDO,
                new BigDecimal("-10.00"),
                MedioPago.EFECTIVO,
                null,
                null
        );
        assertThat(validator.validate(negative)).isNotEmpty();

        PagoPedidoRequest tooManyDecimals = new PagoPedidoRequest(
                TipoPago.SALDO,
                new BigDecimal("100.123"),
                MedioPago.EFECTIVO,
                null,
                null
        );
        assertThat(validator.validate(tooManyDecimals)).isNotEmpty();

        PagoPedidoRequest tooManyIntegers = new PagoPedidoRequest(
                TipoPago.SALDO,
                new BigDecimal("10000000000.00"),
                MedioPago.EFECTIVO,
                null,
                null
        );
        assertThat(validator.validate(tooManyIntegers)).isNotEmpty();
    }
}
