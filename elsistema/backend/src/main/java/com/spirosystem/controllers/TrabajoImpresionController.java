package com.spirosystem.controllers;

import com.spirosystem.dto.ActualizarTrabajoImpresionRequest;
import com.spirosystem.dto.TrabajoImpresionRequest;
import com.spirosystem.dto.TrabajoImpresionResponse;
import com.spirosystem.enums.EstadoTrabajo;
import com.spirosystem.services.TrabajoImpresionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Endpoints REST para la cola de trabajos de impresion y transiciones tecnicas.
 */
@RestController
@RequestMapping("/api/v1/trabajos-impresion")
@RequiredArgsConstructor
public class TrabajoImpresionController {

    private final TrabajoImpresionService trabajoImpresionService;

    @GetMapping
    public ResponseEntity<List<TrabajoImpresionResponse>> listar(
            @RequestParam(required = false) EstadoTrabajo estado,
            @RequestParam(required = false) Long pedidoId,
            @RequestParam(required = false) Long modeloId
    ) {
        return ResponseEntity.ok(trabajoImpresionService.listar(estado, pedidoId, modeloId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<TrabajoImpresionResponse> obtenerPorId(@PathVariable Long id) {
        return ResponseEntity.ok(trabajoImpresionService.obtenerPorId(id));
    }

    @PostMapping
    public ResponseEntity<TrabajoImpresionResponse> crear(@Valid @RequestBody TrabajoImpresionRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(trabajoImpresionService.crear(request));
    }

    @PatchMapping("/{id}")
    public ResponseEntity<TrabajoImpresionResponse> actualizar(
            @PathVariable Long id,
            @Valid @RequestBody ActualizarTrabajoImpresionRequest request
    ) {
        return ResponseEntity.ok(trabajoImpresionService.actualizar(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        trabajoImpresionService.eliminar(id);
        return ResponseEntity.noContent().build();
    }
}
