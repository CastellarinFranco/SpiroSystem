package com.spirosystem.dto;

import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.EstadoProducto;
import com.spirosystem.enums.MedioPago;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class PedidoRequestValidationTest {

    private static Validator validator;

    @BeforeAll
    static void setUpValidator() {
        ValidatorFactory factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @Test
    void acceptsValidQuotePendingOrderWithNullPricesAndOptionalFields() {
        PedidoProductoRequest item = new PedidoProductoRequest(
                null, null, "Dragon dorado 20cm", 1, null, null, null
        );
        PedidoRequest request = new PedidoRequest(
                null, 1L, LocalDate.of(2026, 12, 10), null, null,
                null, null, null, null, EstadoPedido.SOLICITADO,
                false, false, false, null, "Consulta por WhatsApp",
                List.of(item)
        );

        assertThat(validator.validate(request)).isEmpty();
    }

    @Test
    void rejectsMissingClientEmptyProductsInvalidQuantityAndNegativeAmounts() {
        PedidoProductoRequest invalidItem = new PedidoProductoRequest(
                null, null, "   ", 0, new BigDecimal("-10.00"), null, EstadoProducto.SOLICITADO
        );
        PedidoRequest invalid = new PedidoRequest(
                -5, null, null, null, null,
                new BigDecimal("-1.00"), new BigDecimal("-2.00"), new BigDecimal("-3.00"),
                MedioPago.EFECTIVO, EstadoPedido.SOLICITADO,
                false, false, false, null, null,
                List.of(invalidItem)
        );

        Set<ConstraintViolation<PedidoRequest>> violations = validator.validate(invalid);
        assertThat(violations.size()).isGreaterThanOrEqualTo(7);

        PedidoRequest sinProductos = new PedidoRequest(
                null, 1L, null, null, null, null, null, null, null, null,
                false, false, false, null, null, List.of()
        );
        assertThat(validator.validate(sinProductos)).isNotEmpty();
    }

    @Test
    void validatesActualizarEstadoProductoRequest() {
        assertThat(validator.validate(new ActualizarEstadoProductoRequest(EstadoProducto.REALIZADO))).isEmpty();
        assertThat(validator.validate(new ActualizarEstadoProductoRequest(null))).isNotEmpty();
    }

    @Test
    void rejectsAmountsExceedingNumeric12Scale2Precision() {
        PedidoProductoRequest invalidPriceItem = new PedidoProductoRequest(
                null, null, "Dragon", 1, new BigDecimal("12.345"), null, null
        );
        PedidoRequest invalidAmounts = new PedidoRequest(
                null, 1L, null, null, null,
                new BigDecimal("10000000000.00"), new BigDecimal("10.999"), new BigDecimal("10000000000.00"),
                null, EstadoPedido.SOLICITADO,
                null, null, null, null, null,
                List.of(invalidPriceItem)
        );
        assertThat(validator.validate(invalidAmounts)).hasSize(4);
    }

    @Test
    void rejectsNullElementInsideProductosList() {
        PedidoRequest withNullElement = new PedidoRequest(
                null, 1L, null, null, null,
                null, null, null,
                null, EstadoPedido.SOLICITADO,
                null, null, null, null, null,
                Arrays.asList((PedidoProductoRequest) null)
        );
        assertThat(validator.validate(withNullElement)).isNotEmpty();
    }
}
