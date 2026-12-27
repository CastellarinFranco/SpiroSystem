package com.spirosystem.controllers;

import com.spirosystem.dto.ActualizarEstadoProductoRequest;
import com.spirosystem.dto.EntregarPedidoRequest;
import com.spirosystem.dto.PageResponse;
import com.spirosystem.dto.PedidoContadoresResponse;
import com.spirosystem.dto.PedidoProductoResponse;
import com.spirosystem.dto.PedidoRequest;
import com.spirosystem.dto.PedidoResponse;
import com.spirosystem.dto.PedidoResumenResponse;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.EstadoProducto;
import com.spirosystem.enums.MedioPago;
import com.spirosystem.exceptions.BadRequestException;
import com.spirosystem.exceptions.BusinessRuleException;
import com.spirosystem.exceptions.ConflictException;
import com.spirosystem.exceptions.GlobalExceptionHandler;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.services.PedidoService;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(PedidoController.class)
@Import(GlobalExceptionHandler.class)
@ActiveProfiles("test")
class PedidoControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private PedidoService pedidoService;

    private PedidoResponse sampleDetail(EstadoPedido estado) {
        return new PedidoResponse(
                10L, 71, 1L, "Frida",
                LocalDate.of(2026, 12, 10),
                LocalDate.of(2026, 12, 10),
                LocalDate.of(2026, 12, 24),
                null, null,
                new BigDecimal("5000.00"),
                new BigDecimal("5000.00"),
                new BigDecimal("10000.00"),
                new BigDecimal("5000.00"),
                MedioPago.TRANSFERENCIA,
                estado,
                false, false, false, null, null,
                List.of(new PedidoProductoResponse(
                        101L, 2L, "Dragon", "Dragon dorado", 1,
                        new BigDecimal("10000.00"), new BigDecimal("10000.00"),
                        null, EstadoProducto.PENDIENTE_IMPRESION
                )),
                Instant.parse("2026-12-10T10:00:00Z"),
                Instant.parse("2026-12-10T10:00:00Z"),
                true,
                null
        );
    }

    @Test
    void listarForwardsFiltersAndReturnsActiveOrders() throws Exception {
        PedidoResumenResponse item = new PedidoResumenResponse(
                10L, 71, 1L, "Frida",
                LocalDate.of(2026, 12, 10), LocalDate.of(2026, 12, 24),
                new BigDecimal("5000.00"), new BigDecimal("5000.00"),
                new BigDecimal("10000.00"), new BigDecimal("5000.00"),
                MedioPago.TRANSFERENCIA, EstadoPedido.PENDIENTE_IMPRESION, false, 1
        );
        when(pedidoService.listar(EstadoPedido.PENDIENTE_IMPRESION, 1L, "frida", "POR_IMPRIMIR"))
                .thenReturn(List.of(item));

        mockMvc.perform(get("/api/v1/pedidos")
                        .param("estado", "PENDIENTE_IMPRESION")
                        .param("clienteId", "1")
                        .param("q", "frida")
                        .param("filtro", "POR_IMPRIMIR"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].numeroPedido").value(71))
                .andExpect(jsonPath("$[0].saldoPendiente").value(5000.00));
    }

    @Test
    void crearReturns201AndMapsValidationConflictAnd422BusinessRules() throws Exception {
        when(pedidoService.crear(any(PedidoRequest.class))).thenReturn(sampleDetail(EstadoPedido.SOLICITADO));

        mockMvc.perform(post("/api/v1/pedidos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "clienteId": 1,
                                  "estado": "SOLICITADO",
                                  "productos": [
                                    { "descripcionProducto": "Dragon dorado", "cantidad": 1 }
                                  ]
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(10))
                .andExpect(jsonPath("$.numeroPedido").value(71));

        // Sin productos -> 400
        mockMvc.perform(post("/api/v1/pedidos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "clienteId": 1,
                                  "productos": []
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        // Regla RN-PE-03 sin flag -> 422 con confirmationField
        when(pedidoService.crear(any(PedidoRequest.class)))
                .thenThrow(new BusinessRuleException("RN-PE-03", "excepcionSena", "Sena menor al 50%"));

        mockMvc.perform(post("/api/v1/pedidos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "clienteId": 1,
                                  "estado": "PENDIENTE_IMPRESION",
                                  "productos": [
                                    { "descripcionProducto": "Dragon", "cantidad": 1, "precioUnitario": 10000 }
                                  ]
                                }
                                """))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("RN-PE-03"))
                .andExpect(jsonPath("$.confirmationField").value("excepcionSena"))
                .andExpect(jsonPath("$.requiresExceptionConfirmation").value(true));

        // Numero duplicado -> 409
        when(pedidoService.crear(any(PedidoRequest.class)))
                .thenThrow(new ConflictException("Ya existe un pedido con el numero: 71"));

        mockMvc.perform(post("/api/v1/pedidos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "numeroPedido": 71,
                                  "clienteId": 1,
                                  "productos": [
                                    { "descripcionProducto": "Dragon", "cantidad": 1 }
                                  ]
                                }
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
    }

    @Test
    void obtenerYActualizarHandle200And404() throws Exception {
        when(pedidoService.obtenerPorId(10L)).thenReturn(sampleDetail(EstadoPedido.PENDIENTE_IMPRESION));
        when(pedidoService.obtenerPorId(999L)).thenThrow(new ResourceNotFoundException("Pedido no encontrado"));
        when(pedidoService.actualizar(eq(10L), any(PedidoRequest.class))).thenReturn(sampleDetail(EstadoPedido.REALIZADO));

        mockMvc.perform(get("/api/v1/pedidos/10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.productos[0].descripcionProducto").value("Dragon dorado"));

        mockMvc.perform(get("/api/v1/pedidos/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));

        mockMvc.perform(put("/api/v1/pedidos/10")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "clienteId": 1,
                                  "estado": "REALIZADO",
                                  "productos": [
                                    { "id": 101, "descripcionProducto": "Dragon dorado", "cantidad": 1, "precioUnitario": 10000 }
                                  ]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("REALIZADO"));
    }

    @Test
    void patchEndpointsHandleProductoEstadoEntregarCancelarAndDelete() throws Exception {
        when(pedidoService.actualizarEstadoProducto(eq(10L), eq(101L), any(ActualizarEstadoProductoRequest.class)))
                .thenReturn(sampleDetail(EstadoPedido.REALIZADO));
        when(pedidoService.entregar(eq(10L), any())).thenReturn(sampleDetail(EstadoPedido.ENTREGADO));
        when(pedidoService.entregar(eq(11L), any()))
                .thenThrow(new BusinessRuleException("RN-PE-05", "excepcionEntrega", "Saldo pendiente"));
        when(pedidoService.cancelar(10L)).thenReturn(sampleDetail(EstadoPedido.CANCELADO));
        when(pedidoService.cancelar(12L)).thenThrow(new BadRequestException("Pedido ya entregado"));
        when(pedidoService.entregar(eq(13L), any()))
                .thenThrow(new BadRequestException(
                        "No se puede entregar un pedido en estado SOLICITADO; primero debe pasar a produccion"
                ));
        doNothing().when(pedidoService).eliminar(10L);
        doThrow(new ResourceNotFoundException("No encontrado")).when(pedidoService).eliminar(999L);

        mockMvc.perform(patch("/api/v1/pedidos/10/productos/101/estado")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "estadoProducto": "REALIZADO" }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("REALIZADO"));

        mockMvc.perform(patch("/api/v1/pedidos/10/entregar")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "excepcionEntrega": true }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("ENTREGADO"));

        mockMvc.perform(patch("/api/v1/pedidos/11/entregar"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("RN-PE-05"))
                .andExpect(jsonPath("$.confirmationField").value("excepcionEntrega"));

        mockMvc.perform(patch("/api/v1/pedidos/13/entregar"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        mockMvc.perform(patch("/api/v1/pedidos/10/cancelar"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("CANCELADO"));

        mockMvc.perform(patch("/api/v1/pedidos/12/cancelar"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        mockMvc.perform(delete("/api/v1/pedidos/10"))
                .andExpect(status().isNoContent());

        mockMvc.perform(delete("/api/v1/pedidos/999"))
                .andExpect(status().isNotFound());
    }

    @Test
    void listarPaginadoAndContadoresReturnPageAndSummary() throws Exception {
        PedidoResumenResponse item = new PedidoResumenResponse(
                10L, 71, 1L, "Frida",
                LocalDate.of(2026, 12, 10), LocalDate.of(2026, 12, 24),
                new BigDecimal("5000.00"), new BigDecimal("5000.00"),
                new BigDecimal("10000.00"), new BigDecimal("5000.00"),
                MedioPago.TRANSFERENCIA, EstadoPedido.PENDIENTE_IMPRESION, false, 1
        );
        when(pedidoService.listarPaginado(0, 10, null, null, "frida", "POR_IMPRIMIR", "con_saldo", MedioPago.TRANSFERENCIA, "fecha_desc"))
                .thenReturn(new PageResponse<>(List.of(item), 0, 10, 1, 1, true, true));
        when(pedidoService.obtenerContadores())
                .thenReturn(new PedidoContadoresResponse(10, 2, 3, 4, 1, 1, 2));

        mockMvc.perform(get("/api/v1/pedidos/paginado")
                        .param("page", "0")
                        .param("size", "10")
                        .param("q", "frida")
                        .param("filtro", "POR_IMPRIMIR")
                        .param("saldo", "con_saldo")
                        .param("medioPago", "TRANSFERENCIA"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].numeroPedido").value(71))
                .andExpect(jsonPath("$.totalElements").value(1));

        mockMvc.perform(get("/api/v1/pedidos/contadores"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.todos").value(10))
                .andExpect(jsonPath("$.saldoPendiente").value(4));
    }

    @Test
    void listarPaginadoForwardsOrdenParam() throws Exception {
        PedidoResumenResponse item = new PedidoResumenResponse(
                10L, 71, 1L, "Frida",
                LocalDate.of(2026, 12, 10), LocalDate.of(2026, 12, 24),
                new BigDecimal("5000.00"), new BigDecimal("5000.00"),
                new BigDecimal("10000.00"), new BigDecimal("5000.00"),
                MedioPago.TRANSFERENCIA, EstadoPedido.PENDIENTE_IMPRESION, false, 1
        );
        when(pedidoService.listarPaginado(0, 10, null, null, "frida", "POR_IMPRIMIR", "con_saldo", MedioPago.TRANSFERENCIA, "monto_desc"))
                .thenReturn(new PageResponse<>(List.of(item), 0, 10, 1, 1, true, true));

        mockMvc.perform(get("/api/v1/pedidos/paginado")
                        .param("page", "0")
                        .param("size", "10")
                        .param("q", "frida")
                        .param("filtro", "POR_IMPRIMIR")
                        .param("saldo", "con_saldo")
                        .param("medioPago", "TRANSFERENCIA")
                        .param("orden", "monto_desc"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].numeroPedido").value(71));
    }

    @Test
    void crearAndEntregarRejectOversizedNotasAndTooManyProductos() throws Exception {
        String longNotas = "a".repeat(2001);
        String bodyLongNotas = """
                {
                  "clienteId": 1,
                  "notas": "%s",
                  "productos": [{"descripcionProducto": "Item", "cantidad": 1}]
                }
                """.formatted(longNotas);

        mockMvc.perform(post("/api/v1/pedidos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyLongNotas))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details.notas").exists());

        StringBuilder itemsJson = new StringBuilder();
        for (int i = 0; i < 101; i++) {
            if (i > 0) {
                itemsJson.append(',');
            }
            itemsJson.append("{\"descripcionProducto\":\"Item ").append(i).append("\",\"cantidad\":1}");
        }
        String bodyTooManyItems = """
                {
                  "clienteId": 1,
                  "productos": [%s]
                }
                """.formatted(itemsJson);

        mockMvc.perform(post("/api/v1/pedidos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyTooManyItems))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details.productos").exists());

        String bodyLongEntrega = """
                {
                  "notasExcepcion": "%s"
                }
                """.formatted(longNotas);

        mockMvc.perform(patch("/api/v1/pedidos/10/entregar")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bodyLongEntrega))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details.notasExcepcion").exists());
    }
}
