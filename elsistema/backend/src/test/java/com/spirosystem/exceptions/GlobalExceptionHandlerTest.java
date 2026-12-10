package com.spirosystem.exceptions;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = GlobalExceptionHandlerTest.StubController.class)
@Import({GlobalExceptionHandler.class, GlobalExceptionHandlerTest.StubController.class})
@ActiveProfiles("test")
class GlobalExceptionHandlerTest {

    @Autowired
    private MockMvc mockMvc;

    record SamplePayload(@NotBlank(message = "El nombre es obligatorio") String nombre) {
    }

    @RestController
    @RequestMapping("/api/v1/test-errors")
    static class StubController {

        @PostMapping("/validation")
        void validate(@Valid @RequestBody SamplePayload payload) {
            // No-op stub endpoint for MockMvc validation test
        }

        @GetMapping("/not-found")
        void notFound() {
            throw new ResourceNotFoundException("Cliente no encontrado");
        }

        @GetMapping("/conflict")
        void conflict() {
            throw new ConflictException("Ya existe un cliente activo con ese WhatsApp");
        }

        @GetMapping("/business-rule")
        void businessRule() {
            throw new BusinessRuleException(
                    "RN-PE-03",
                    "excepcionSena",
                    "La sena es menor al 50% sugerido"
            );
        }
    }

    @Test
    void validationErrorReturns400WithFieldDetails() throws Exception {
        mockMvc.perform(post("/api/v1/test-errors/validation")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nombre\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.details.nombre").value("El nombre es obligatorio"));
    }

    @Test
    void resourceNotFoundReturns404() throws Exception {
        mockMvc.perform(get("/api/v1/test-errors/not-found"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"))
                .andExpect(jsonPath("$.message").value("Cliente no encontrado"));
    }

    @Test
    void conflictReturns409() throws Exception {
        mockMvc.perform(get("/api/v1/test-errors/conflict"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"))
                .andExpect(jsonPath("$.message").value("Ya existe un cliente activo con ese WhatsApp"));
    }

    @Test
    void businessRuleExceptionReturns422WithOverrideMetadata() throws Exception {
        mockMvc.perform(get("/api/v1/test-errors/business-rule"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.code").value("RN-PE-03"))
                .andExpect(jsonPath("$.confirmationField").value("excepcionSena"))
                .andExpect(jsonPath("$.requiresExceptionConfirmation").value(true));
    }
}
