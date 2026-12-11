package com.spirosystem.controllers;

import com.spirosystem.dto.BitacoraModeloEntryResponse;
import com.spirosystem.dto.ModeloRequest;
import com.spirosystem.dto.ModeloResponse;
import com.spirosystem.enums.ResultadoBitacora;
import com.spirosystem.services.ModeloService;
import com.spirosystem.services.TrabajoImpresionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Endpoints REST para la biblioteca de modelos 3D de Spiro.
 */
@RestController
@RequestMapping("/api/v1/modelos")
@RequiredArgsConstructor
public class ModeloController {

    private final ModeloService modeloService;
    private final TrabajoImpresionService trabajoImpresionService;

    @GetMapping
    public ResponseEntity<List<ModeloResponse>> listar(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String categoria
    ) {
        return ResponseEntity.ok(modeloService.listar(q, categoria));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ModeloResponse> obtenerPorId(@PathVariable Long id) {
        return ResponseEntity.ok(modeloService.obtenerPorId(id));
    }

    @GetMapping("/{id}/bitacora")
    public ResponseEntity<List<BitacoraModeloEntryResponse>> obtenerBitacora(
            @PathVariable Long id,
            @RequestParam(required = false) ResultadoBitacora resultado
    ) {
        return ResponseEntity.ok(trabajoImpresionService.listarBitacoraPorModelo(id, resultado));
    }

    @PostMapping
    public ResponseEntity<ModeloResponse> crear(@Valid @RequestBody ModeloRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(modeloService.crear(request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ModeloResponse> actualizar(
            @PathVariable Long id,
            @Valid @RequestBody ModeloRequest request
    ) {
        return ResponseEntity.ok(modeloService.actualizar(id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        modeloService.eliminar(id);
        return ResponseEntity.noContent().build();
    }
}
