package com.spirosystem.controllers;

import com.spirosystem.dto.BitacoraModeloEntryResponse;
import com.spirosystem.dto.ModeloRequest;
import com.spirosystem.dto.ModeloResponse;
import com.spirosystem.enums.EstadoTrabajo;
import com.spirosystem.enums.ResultadoBitacora;
import com.spirosystem.exceptions.GlobalExceptionHandler;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.services.ModeloService;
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
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ModeloController.class)
@Import(GlobalExceptionHandler.class)
@ActiveProfiles("test")
class ModeloControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ModeloService modeloService;

    @MockitoBean
    private TrabajoImpresionService trabajoImpresionService;

    @Test
    void listarReturnsActiveModelsAndForwardsFilters() throws Exception {
        ModeloResponse item = new ModeloResponse(
                1L, "Dragon Articulado", "Decoracion",
                "https://makerworld.com/en/models/123",
                "D:\\Spiro\\STL\\dragon.stl",
                "https://drive.google.com/drive/folders/abc",
                "PLA silk",
                Instant.parse("2026-12-10T10:00:00Z"),
                Instant.parse("2026-12-10T10:00:00Z")
        );
        when(modeloService.listar(null, null)).thenReturn(List.of(item));
        when(modeloService.listar("dragon", "Decoracion")).thenReturn(List.of(item));

        mockMvc.perform(get("/api/v1/modelos"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(1))
                .andExpect(jsonPath("$[0].nombre").value("Dragon Articulado"));

        mockMvc.perform(get("/api/v1/modelos")
                        .param("q", "dragon")
                        .param("categoria", "Decoracion"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].categoria").value("Decoracion"));
    }

    @Test
    void obtenerPorIdReturnsDetailOrNotFound() throws Exception {
        ModeloResponse detail = new ModeloResponse(
                3L, "Maceta Groot", "Decoracion", null, null, null, null,
                Instant.parse("2026-12-01T10:00:00Z"),
                Instant.parse("2026-12-10T10:00:00Z")
        );
        when(modeloService.obtenerPorId(3L)).thenReturn(detail);
        when(modeloService.obtenerPorId(999L)).thenThrow(new ResourceNotFoundException("Modelo no encontrado"));

        mockMvc.perform(get("/api/v1/modelos/3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nombre").value("Maceta Groot"));

        mockMvc.perform(get("/api/v1/modelos/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void crearReturnsCreatedOnMinimalPayloadAndBadRequestOnInvalidInput() throws Exception {
        ModeloResponse created = new ModeloResponse(
                10L, "Aro Simple", null, null, null, null, null,
                Instant.parse("2026-12-10T10:00:00Z"),
                Instant.parse("2026-12-10T10:00:00Z")
        );
        when(modeloService.crear(any(ModeloRequest.class))).thenReturn(created);

        mockMvc.perform(post("/api/v1/modelos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "nombre": "Aro Simple"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(10))
                .andExpect(jsonPath("$.nombre").value("Aro Simple"));

        mockMvc.perform(post("/api/v1/modelos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "nombre": "   "
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        mockMvc.perform(post("/api/v1/modelos")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "nombre": "Link Malo",
                                  "urlOrigen": "not-a-url"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    void actualizarHandlesOkAndNotFound() throws Exception {
        ModeloResponse updated = new ModeloResponse(
                4L, "Llavero Goku", "Llaveros",
                "https://cults3d.com/en/3d-model/goku",
                "D:\\Spiro\\STL\\goku.stl",
                null,
                "Sin soportes",
                Instant.parse("2026-12-01T10:00:00Z"),
                Instant.parse("2026-12-10T10:00:00Z")
        );
        when(modeloService.actualizar(eq(4L), any(ModeloRequest.class))).thenReturn(updated);
        when(modeloService.actualizar(eq(404L), any(ModeloRequest.class)))
                .thenThrow(new ResourceNotFoundException("Modelo no encontrado"));

        mockMvc.perform(put("/api/v1/modelos/4")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "nombre": "Llavero Goku",
                                  "categoria": "Llaveros",
                                  "urlOrigen": "https://cults3d.com/en/3d-model/goku",
                                  "rutaArchivoLocal": "D:\\\\Spiro\\\\STL\\\\goku.stl",
                                  "notasTecnicas": "Sin soportes"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.urlOrigen").value("https://cults3d.com/en/3d-model/goku"));

        mockMvc.perform(put("/api/v1/modelos/404")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "nombre": "Inexistente"
                                }
                                """))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void eliminarReturnsNoContentOrNotFound() throws Exception {
        doNothing().when(modeloService).eliminar(11L);
        doThrow(new ResourceNotFoundException("Modelo no encontrado"))
                .when(modeloService).eliminar(999L);

        mockMvc.perform(delete("/api/v1/modelos/11"))
                .andExpect(status().isNoContent());

        mockMvc.perform(delete("/api/v1/modelos/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void obtenerBitacoraReturnsModelHistoryWithFilterAndMaps404() throws Exception {
        BitacoraModeloEntryResponse entry = new BitacoraModeloEntryResponse(
                500L, 10L, 71, 100L, "Dragon dorado", "Frida",
                EstadoTrabajo.PENDIENTE, ResultadoBitacora.PROBLEMA_DETECTADO,
                "PLA Dorado", new BigDecimal("85.00"), new BigDecimal("3.50"),
                "Subir cama a 65C", null,
                Instant.parse("2026-12-10T10:00:00Z"),
                null,
                Instant.parse("2026-12-10T10:00:00Z")
        );
        when(trabajoImpresionService.listarBitacoraPorModelo(2L, ResultadoBitacora.PROBLEMA_DETECTADO))
                .thenReturn(List.of(entry));
        when(trabajoImpresionService.listarBitacoraPorModelo(999L, null))
                .thenThrow(new ResourceNotFoundException("Modelo no encontrado"));

        mockMvc.perform(get("/api/v1/modelos/2/bitacora")
                        .param("resultado", "PROBLEMA_DETECTADO"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].trabajoId").value(500))
                .andExpect(jsonPath("$[0].resultadoBitacora").value("PROBLEMA_DETECTADO"));

        mockMvc.perform(get("/api/v1/modelos/999/bitacora"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }
}
