package com.spirosystem.controllers;

import com.spirosystem.dto.ClienteRequest;
import com.spirosystem.dto.ClienteResponse;
import com.spirosystem.dto.ClienteResumenResponse;
import com.spirosystem.dto.PageResponse;
import com.spirosystem.exceptions.ConflictException;
import com.spirosystem.exceptions.GlobalExceptionHandler;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.services.ClienteService;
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

@WebMvcTest(ClienteController.class)
@Import(GlobalExceptionHandler.class)
@ActiveProfiles("test")
class ClienteControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private ClienteService clienteService;

    @Test
    void listarReturnsActiveClientsAndForwardsSearchQuery() throws Exception {
        ClienteResumenResponse item = new ClienteResumenResponse(
                1L, "Ana Gomez", "Anita", "3511112222", "@anita", Instant.parse("2026-12-10T10:00:00Z")
        );
        when(clienteService.listar(null)).thenReturn(List.of(item));
        when(clienteService.listar("anita")).thenReturn(List.of(item));

        mockMvc.perform(get("/api/v1/clientes"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(1))
                .andExpect(jsonPath("$[0].apodo").value("Anita"));

        mockMvc.perform(get("/api/v1/clientes").param("q", "anita"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].nombreCompleto").value("Ana Gomez"));
    }

    @Test
    void obtenerPorIdReturnsDetailOrNotFound() throws Exception {
        ClienteResponse detail = new ClienteResponse(
                3L, "Carlos Ruiz", "Charly", "3513334444", "@charly",
                "Cliente frecuente", 2L, new BigDecimal("24000.00"),
                Instant.parse("2026-12-01T10:00:00Z"),
                Instant.parse("2026-12-10T10:00:00Z")
        );
        when(clienteService.obtenerPorId(3L)).thenReturn(detail);
        when(clienteService.obtenerPorId(999L)).thenThrow(new ResourceNotFoundException("Cliente no encontrado"));

        mockMvc.perform(get("/api/v1/clientes/3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.cantidadPedidos").value(2))
                .andExpect(jsonPath("$.totalGastado").value(24000.00));

        mockMvc.perform(get("/api/v1/clientes/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void crearReturnsCreatedOnValidPayloadAndErrorsOnInvalidOrConflict() throws Exception {
        ClienteResponse created = new ClienteResponse(
                10L, null, "Frida", null, "@frida", null,
                0L, BigDecimal.ZERO,
                Instant.parse("2026-12-10T10:00:00Z"),
                Instant.parse("2026-12-10T10:00:00Z")
        );
        when(clienteService.crear(any(ClienteRequest.class))).thenReturn(created);

        mockMvc.perform(post("/api/v1/clientes")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "apodo": "Frida",
                                  "instagram": "@frida"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(10))
                .andExpect(jsonPath("$.apodo").value("Frida"));

        mockMvc.perform(post("/api/v1/clientes")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "nombreCompleto": "   ",
                                  "apodo": "",
                                  "whatsapp": "3511112222"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));

        when(clienteService.crear(any(ClienteRequest.class)))
                .thenThrow(new ConflictException("Ya existe un cliente activo con ese WhatsApp"));

        mockMvc.perform(post("/api/v1/clientes")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "nombreCompleto": "Duplicado",
                                  "whatsapp": "3511112222"
                                }
                                """))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));
    }

    @Test
    void actualizarHandlesOkNotFoundAndConflict() throws Exception {
        ClienteResponse updated = new ClienteResponse(
                4L, "Lucia Perez", "Lu", "3514445555", "@luperez", null,
                1L, new BigDecimal("8500.00"),
                Instant.parse("2026-12-01T10:00:00Z"),
                Instant.parse("2026-12-10T10:00:00Z")
        );
        when(clienteService.actualizar(eq(4L), any(ClienteRequest.class))).thenReturn(updated);
        when(clienteService.actualizar(eq(404L), any(ClienteRequest.class)))
                .thenThrow(new ResourceNotFoundException("Cliente no encontrado"));

        mockMvc.perform(put("/api/v1/clientes/4")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "nombreCompleto": "Lucia Perez",
                                  "apodo": "Lu",
                                  "whatsapp": "3514445555",
                                  "instagram": "@luperez"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nombreCompleto").value("Lucia Perez"));

        mockMvc.perform(put("/api/v1/clientes/404")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "apodo": "Nadie"
                                }
                                """))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void eliminarReturnsNoContentOrConflictWhenBlocked() throws Exception {
        doNothing().when(clienteService).eliminar(11L);
        doThrow(new ConflictException("No se puede eliminar el cliente porque tiene pedidos activos en curso"))
                .when(clienteService).eliminar(12L);
        doThrow(new ResourceNotFoundException("Cliente no encontrado"))
                .when(clienteService).eliminar(999L);

        mockMvc.perform(delete("/api/v1/clientes/11"))
                .andExpect(status().isNoContent());

        mockMvc.perform(delete("/api/v1/clientes/12"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"));

        mockMvc.perform(delete("/api/v1/clientes/999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    @Test
    void listarPaginadoForwardsPageAndFilterParams() throws Exception {
        ClienteResumenResponse item = new ClienteResumenResponse(
                1L, "Ana Gomez", "Anita", "3511112222", "@anita", Instant.parse("2026-12-10T10:00:00Z")
        );
        when(clienteService.listarPaginado(1, 10, "ana", null, null, "whatsapp", "az"))
                .thenReturn(new PageResponse<>(List.of(item), 1, 10, 11, 2, false, true));

        mockMvc.perform(get("/api/v1/clientes/paginado")
                        .param("page", "1")
                        .param("size", "10")
                        .param("nombre", "ana")
                        .param("canal", "whatsapp")
                        .param("orden", "az"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].nombreCompleto").value("Ana Gomez"))
                .andExpect(jsonPath("$.totalElements").value(11))
                .andExpect(jsonPath("$.totalPages").value(2));
    }
}
