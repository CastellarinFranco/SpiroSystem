package com.spirosystem.controllers;

import com.spirosystem.dto.PagoPedidoRequest;
import com.spirosystem.dto.PagoPedidoResponse;
import com.spirosystem.enums.MedioPago;
import com.spirosystem.enums.TipoPago;
import com.spirosystem.exceptions.BadRequestException;
import com.spirosystem.exceptions.GlobalExceptionHandler;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.services.PagoService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(PagoController.class)
@Import(GlobalExceptionHandler.class)
@ActiveProfiles("test")
class PagoControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private PagoService pagoService;

    @Test
    void listarReturnsActivePaymentsOr404() throws Exception {
        PagoPedidoResponse item = new PagoPedidoResponse(
                1L, 10L, TipoPago.SENA, new BigDecimal("5000.00"),
                MedioPago.EFECTIVO, LocalDate.of(2026, 12, 10), "Sena",
                new BigDecimal("5000.00"), new BigDecimal("5000.00"),
                MedioPago.EFECTIVO, null, Instant.parse("2026-12-10T10:00:00Z")
        );
        when(pagoService.listar(10L)).thenReturn(List.of(item));
        when(pagoService.listar(999L)).thenThrow(new ResourceNotFoundException("Pedido no encontrado"));

        mockMvc.perform(get("/api/v1/pedidos/10/pagos"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(1))
                .andExpect(jsonPath("$[0].tipo").value("SENA"));

        mockMvc.perform(get("/api/v1/pedidos/999/pagos"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void registrarReturns201AndMapsValidationAndBusinessBadRequests() throws Exception {
        PagoPedidoResponse created = new PagoPedidoResponse(
                2L, 10L, TipoPago.SALDO, new BigDecimal("5000.00"),
                MedioPago.TRANSFERENCIA, LocalDate.of(2026, 12, 12), null,
                new BigDecimal("10000.00"), BigDecimal.ZERO,
                MedioPago.MIXTO, LocalDate.of(2026, 12, 12), Instant.parse("2026-12-12T10:00:00Z")
        );
        when(pagoService.registrar(eq(10L), any(PagoPedidoRequest.class))).thenReturn(created);

        mockMvc.perform(post("/api/v1/pedidos/10/pagos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "tipo": "SALDO",
                                  "monto": 5000.00,
                                  "medioPago": "TRANSFERENCIA",
                                  "fechaPago": "2026-12-12"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(2))
                .andExpect(jsonPath("$.pedidoMedioPago").value("MIXTO"))
                .andExpect(jsonPath("$.pedidoFechaSaldado").value("2026-12-12"));

        mockMvc.perform(post("/api/v1/pedidos/10/pagos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "tipo": "SENA",
                                  "monto": 0,
                                  "medioPago": "EFECTIVO"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        when(pagoService.registrar(eq(11L), any(PagoPedidoRequest.class)))
                .thenThrow(new BadRequestException("No se pueden registrar pagos en un pedido cancelado"));

        mockMvc.perform(post("/api/v1/pedidos/11/pagos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "tipo": "SENA",
                                  "monto": 3000.00,
                                  "medioPago": "EFECTIVO"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }

    @Test
    void anularReturns204Or404() throws Exception {
        doNothing().when(pagoService).anular(10L, 2L);
        doThrow(new ResourceNotFoundException("Pago no encontrado")).when(pagoService).anular(10L, 999L);

        mockMvc.perform(delete("/api/v1/pedidos/10/pagos/2"))
                .andExpect(status().isNoContent());

        mockMvc.perform(delete("/api/v1/pedidos/10/pagos/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }
}
