package com.spirosystem.exceptions;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;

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

        @GetMapping("/illegal-arg")
        void illegalArg() {
            throw new IllegalArgumentException("Argumento invalido");
        }

        @GetMapping("/type-mismatch")
        void typeMismatch(@RequestParam Long id) {
            // No-op stub endpoint for type mismatch test
        }

        @GetMapping("/data-integrity")
        void dataIntegrity() {
            throw new DataIntegrityViolationException("could not execute statement [ERROR: duplicate key]");
        }

        @GetMapping("/arithmetic")
        void arithmetic() {
            throw new ArithmeticException("Non-terminating decimal expansion");
        }

        @GetMapping("/boom")
        void boom() {
            throw new RuntimeException("SENSITIVE_SQL_DETAILS");
        }

        @GetMapping(value = "/json-only", produces = MediaType.APPLICATION_JSON_VALUE)
        java.util.Map<String, String> jsonOnly() {
            return java.util.Map.of("ok", "true");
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
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("RN-PE-03"))
                .andExpect(jsonPath("$.confirmationField").value("excepcionSena"))
                .andExpect(jsonPath("$.requiresExceptionConfirmation").value(true));
    }

    @Test
    void handlesIllegalArgumentMalformedJsonTypeMismatchAndDataIntegrityUniformly() throws Exception {
        mockMvc.perform(get("/api/v1/test-errors/illegal-arg"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"))
                .andExpect(jsonPath("$.message").value("Argumento invalido"));

        mockMvc.perform(post("/api/v1/test-errors/validation")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{invalid-json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PAYLOAD"));

        mockMvc.perform(get("/api/v1/test-errors/type-mismatch").param("id", "abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PARAMETER"));

        mockMvc.perform(get("/api/v1/test-errors/data-integrity"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("CONFLICT"))
                .andExpect(jsonPath("$.message").value("Conflicto de integridad con los datos existentes"));
    }

    @Test
    void handlesMethodNotAllowedUnsupportedMediaTypeArithmeticAndInternalErrorsUniformly() throws Exception {
        mockMvc.perform(post("/api/v1/test-errors/not-found"))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"));

        mockMvc.perform(post("/api/v1/test-errors/validation")
                        .contentType(MediaType.TEXT_PLAIN)
                        .content("plain"))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.code").value("UNSUPPORTED_MEDIA_TYPE"));

        mockMvc.perform(get("/api/v1/test-errors/arithmetic"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("BAD_REQUEST"));

        mockMvc.perform(get("/api/v1/test-errors/boom"))
                .andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.code").value("INTERNAL_ERROR"))
                .andExpect(jsonPath("$.message").value("Ocurrio un error interno inesperado"));

        mockMvc.perform(get("/api/v1/test-errors/type-mismatch"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PARAMETER"));

        mockMvc.perform(get("/api/v1/test-errors/json-only")
                        .accept(MediaType.APPLICATION_XML))
                .andExpect(status().isNotAcceptable())
                .andExpect(jsonPath("$.code").value("NOT_ACCEPTABLE"));
    }
}
