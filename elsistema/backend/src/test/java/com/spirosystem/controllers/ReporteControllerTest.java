package com.spirosystem.controllers;

import com.spirosystem.dto.ClienteFrecuenteResponse;
import com.spirosystem.dto.ModeloMasVendidoResponse;
import com.spirosystem.dto.PendienteImpresionResponse;
import com.spirosystem.dto.SaldoPendienteResponse;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.EstadoProducto;
import com.spirosystem.exceptions.BadRequestException;
import com.spirosystem.exceptions.GlobalExceptionHandler;
import com.spirosystem.services.ReporteService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ReporteController.class)
@Import(GlobalExceptionHandler.class)
@ActiveProfiles("test")
class ReporteControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ReporteService reporteService;

    @Test
    void endpointsReturnReportPayloadsAndForwardParams() throws Exception {
        when(reporteService.clientesFrecuentes(
                LocalDate.of(2026, 12, 1),
                LocalDate.of(2026, 12, 31),
                5
        )).thenReturn(List.of(new ClienteFrecuenteResponse(
                1L, "Ana Gomez", "+549351", "@anita", 4L,
                new BigDecimal("80000"), new BigDecimal("70000"), LocalDate.of(2026, 12, 10)
        )));

        when(reporteService.modelosMasVendidos(null, null, null))
                .thenReturn(List.of(new ModeloMasVendidoResponse(
                        4L, "Dragon Articulado", "Decoracion", 11L, 7L, new BigDecimal("165000")
                )));

        when(reporteService.pendientesImpresion())
                .thenReturn(List.of(new PendienteImpresionResponse(
                        101L, 74L, 74, 1L, "Ana Gomez", 4L, "Dragon Articulado",
                        "Dragon 25cm", 1, EstadoProducto.PENDIENTE_IMPRESION,
                        LocalDate.of(2026, 12, 24), false
                )));

        when(reporteService.saldosPendientes())
                .thenReturn(List.of(new SaldoPendienteResponse(
                        74L, 74, 1L, "Ana Gomez", EstadoPedido.PENDIENTE_IMPRESION,
                        LocalDate.of(2026, 12, 10), LocalDate.of(2026, 12, 24),
                        new BigDecimal("20000"), new BigDecimal("10000"), new BigDecimal("10000"),
                        false, false, null
                )));

        mockMvc.perform(get("/api/v1/reportes/clientes-frecuentes")
                        .param("fechaDesde", "2026-12-01")
                        .param("fechaHasta", "2026-12-31")
                        .param("limit", "5"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].clienteDisplay").value("Ana Gomez"))
                .andExpect(jsonPath("$[0].cantidadPedidos").value(4));

        mockMvc.perform(get("/api/v1/reportes/modelos-mas-vendidos"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].nombre").value("Dragon Articulado"))
                .andExpect(jsonPath("$[0].unidadesVendidas").value(11));

        mockMvc.perform(get("/api/v1/reportes/pendientes-impresion"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].numeroPedido").value(74));

        mockMvc.perform(get("/api/v1/reportes/saldos-pendientes"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].saldoPendiente").value(10000));
    }

    @Test
    void invalidDateRangeReturns400() throws Exception {
        when(reporteService.clientesFrecuentes(
                LocalDate.of(2026, 12, 31),
                LocalDate.of(2026, 12, 1),
                null
        )).thenThrow(new BadRequestException("La fecha desde no puede ser posterior a la fecha hasta"));

        mockMvc.perform(get("/api/v1/reportes/clientes-frecuentes")
                        .param("fechaDesde", "2026-12-31")
                        .param("fechaHasta", "2026-12-01"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));
    }
}
