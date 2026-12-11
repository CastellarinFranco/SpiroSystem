package com.spirosystem.controllers;

import com.spirosystem.dto.ActualizarTrabajoImpresionRequest;
import com.spirosystem.dto.TrabajoImpresionRequest;
import com.spirosystem.dto.TrabajoImpresionResponse;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.EstadoProducto;
import com.spirosystem.enums.EstadoTrabajo;
import com.spirosystem.enums.ResultadoBitacora;
import com.spirosystem.exceptions.BadRequestException;
import com.spirosystem.exceptions.BusinessRuleException;
import com.spirosystem.exceptions.GlobalExceptionHandler;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.services.TrabajoImpresionService;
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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(TrabajoImpresionController.class)
@Import(GlobalExceptionHandler.class)
@ActiveProfiles("test")
class TrabajoImpresionControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private TrabajoImpresionService trabajoImpresionService;

    private TrabajoImpresionResponse sampleResponse(EstadoTrabajo estado, ResultadoBitacora resultado) {
        return new TrabajoImpresionResponse(
                500L, 100L, "Dragon dorado", EstadoProducto.PENDIENTE_IMPRESION,
                10L, 71, EstadoPedido.PENDIENTE_IMPRESION, LocalDate.of(2026, 12, 24),
                "Frida", 2L, "Dragon Articulado",
                estado, "PLA Dorado", new BigDecimal("85.00"), new BigDecimal("3.50"),
                resultado, "Cama 60C", "https://drive.google.com/file/d/ok",
                Instant.parse("2026-12-10T10:00:00Z"),
                null,
                Instant.parse("2026-12-10T10:00:00Z"),
                Instant.parse("2026-12-10T10:00:00Z")
        );
    }

    @Test
    void listarAndObtenerPorIdForwardFiltersAndMap404() throws Exception {
        when(trabajoImpresionService.listar(EstadoTrabajo.PENDIENTE, 10L, 2L))
                .thenReturn(List.of(sampleResponse(EstadoTrabajo.PENDIENTE, null)));
        when(trabajoImpresionService.obtenerPorId(500L))
                .thenReturn(sampleResponse(EstadoTrabajo.IMPRIMIENDO, null));
        when(trabajoImpresionService.obtenerPorId(999L))
                .thenThrow(new ResourceNotFoundException("Trabajo no encontrado"));

        mockMvc.perform(get("/api/v1/trabajos-impresion")
                        .param("estado", "PENDIENTE")
                        .param("pedidoId", "10")
                        .param("modeloId", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(500))
                .andExpect(jsonPath("$[0].numeroPedido").value(71));

        mockMvc.perform(get("/api/v1/trabajos-impresion/500"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.estado").value("IMPRIMIENDO"));

        mockMvc.perform(get("/api/v1/trabajos-impresion/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void crearAndActualizarHandle201And200AndRejectFallidoAnd422() throws Exception {
        when(trabajoImpresionService.crear(any(TrabajoImpresionRequest.class)))
                .thenReturn(sampleResponse(EstadoTrabajo.IMPRIMIENDO, null));

        mockMvc.perform(post("/api/v1/trabajos-impresion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "pedidoProductoId": 100,
                                  "estado": "IMPRIMIENDO"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(500))
                .andExpect(jsonPath("$.estado").value("IMPRIMIENDO"));

        // Estado FALLIDO no existe -> 400 INVALID_PAYLOAD
        mockMvc.perform(post("/api/v1/trabajos-impresion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "pedidoProductoId": 100,
                                  "estado": "FALLIDO"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PAYLOAD"));

        // Regla RN-PE-03 en promocion -> 422
        when(trabajoImpresionService.actualizar(eq(501L), any(ActualizarTrabajoImpresionRequest.class)))
                .thenThrow(new BusinessRuleException("RN-PE-03", "excepcionSena", "Falta sena"));

        mockMvc.perform(patch("/api/v1/trabajos-impresion/501")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "estado": "IMPRESO",
                                  "resultadoBitacora": "BIEN"
                                }
                                """))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("RN-PE-03"))
                .andExpect(jsonPath("$.confirmationField").value("excepcionSena"));

        when(trabajoImpresionService.actualizar(eq(500L), any(ActualizarTrabajoImpresionRequest.class)))
                .thenReturn(sampleResponse(EstadoTrabajo.PENDIENTE, ResultadoBitacora.PROBLEMA_DETECTADO));

        mockMvc.perform(patch("/api/v1/trabajos-impresion/500")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "estado": "PENDIENTE",
                                  "resultadoBitacora": "PROBLEMA_DETECTADO",
                                  "notasTecnicas": "Ajustar retraccion"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.resultadoBitacora").value("PROBLEMA_DETECTADO"));
    }

    @Test
    void eliminarReturns204AndMaps400And404() throws Exception {
        doNothing().when(trabajoImpresionService).eliminar(500L);
        doThrow(new ResourceNotFoundException("No encontrado")).when(trabajoImpresionService).eliminar(999L);
        when(trabajoImpresionService.crear(any(TrabajoImpresionRequest.class)))
                .thenThrow(new BadRequestException("Pedido cancelado"));

        mockMvc.perform(post("/api/v1/trabajos-impresion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"pedidoProductoId\": 100}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        mockMvc.perform(delete("/api/v1/trabajos-impresion/500"))
                .andExpect(status().isNoContent());

        mockMvc.perform(delete("/api/v1/trabajos-impresion/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }
}
