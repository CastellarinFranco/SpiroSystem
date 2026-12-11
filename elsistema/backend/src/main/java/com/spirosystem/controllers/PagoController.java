package com.spirosystem.controllers;

import com.spirosystem.dto.PagoPedidoRequest;
import com.spirosystem.dto.PagoPedidoResponse;
import com.spirosystem.services.PagoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Endpoints REST para registro, consulta y anulacion logica de pagos de pedido.
 */
@RestController
@RequestMapping("/api/v1/pedidos/{pedidoId}/pagos")
@RequiredArgsConstructor
public class PagoController {

    private final PagoService pagoService;

    @GetMapping
    public ResponseEntity<List<PagoPedidoResponse>> listar(@PathVariable Long pedidoId) {
        return ResponseEntity.ok(pagoService.listar(pedidoId));
    }

    @PostMapping
    public ResponseEntity<PagoPedidoResponse> registrar(
            @PathVariable Long pedidoId,
            @Valid @RequestBody PagoPedidoRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(pagoService.registrar(pedidoId, request));
    }

    @DeleteMapping("/{pagoId}")
    public ResponseEntity<Void> anular(
            @PathVariable Long pedidoId,
            @PathVariable Long pagoId
    ) {
        pagoService.anular(pedidoId, pagoId);
        return ResponseEntity.noContent().build();
    }
}
