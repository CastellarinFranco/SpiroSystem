package com.spirosystem.controllers;

import com.spirosystem.dto.ActualizarEstadoProductoRequest;
import com.spirosystem.dto.EntregarPedidoRequest;
import com.spirosystem.dto.PageResponse;
import com.spirosystem.dto.PedidoContadoresResponse;
import com.spirosystem.dto.PedidoRequest;
import com.spirosystem.dto.PedidoResponse;
import com.spirosystem.dto.PedidoResumenResponse;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.MedioPago;
import com.spirosystem.services.PedidoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Endpoints REST para pedidos multi-producto, reglas comerciales con excepcion y baja logica.
 */
@RestController
@RequestMapping("/api/v1/pedidos")
@RequiredArgsConstructor
public class PedidoController {

    private final PedidoService pedidoService;

    @GetMapping
    public ResponseEntity<List<PedidoResumenResponse>> listar(
            @RequestParam(required = false) EstadoPedido estado,
            @RequestParam(required = false) Long clienteId,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String filtro
    ) {
        return ResponseEntity.ok(pedidoService.listar(estado, clienteId, q, filtro));
    }

    @GetMapping("/paginado")
    public ResponseEntity<PageResponse<PedidoResumenResponse>> listarPaginado(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) EstadoPedido estado,
            @RequestParam(required = false) Long clienteId,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String filtro,
            @RequestParam(required = false) String saldo,
            @RequestParam(required = false) MedioPago medioPago,
            @RequestParam(defaultValue = "fecha_desc") String orden
    ) {
        return ResponseEntity.ok(
                pedidoService.listarPaginado(page, size, estado, clienteId, q, filtro, saldo, medioPago, orden)
        );
    }

    @GetMapping("/contadores")
    public ResponseEntity<PedidoContadoresResponse> obtenerContadores() {
        return ResponseEntity.ok(pedidoService.obtenerContadores());
    }

    @GetMapping("/{id}")
    public ResponseEntity<PedidoResponse> obtenerPorId(@PathVariable Long id) {
        return ResponseEntity.ok(pedidoService.obtenerPorId(id));
    }

    @GetMapping("/eliminados/{id}")
    public ResponseEntity<PedidoResponse> obtenerEliminadoPorId(@PathVariable Long id) {
        return ResponseEntity.ok(pedidoService.obtenerEliminadoPorId(id));
    }

    @PostMapping
    public ResponseEntity<PedidoResponse> crear(@Valid @RequestBody PedidoRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(pedidoService.crear(request));
    }

    @PutMapping("/{id}")
    public ResponseEntity<PedidoResponse> actualizar(
            @PathVariable Long id,
            @Valid @RequestBody PedidoRequest request
    ) {
        return ResponseEntity.ok(pedidoService.actualizar(id, request));
    }

    @PatchMapping("/{pedidoId}/productos/{productoId}/estado")
    public ResponseEntity<PedidoResponse> actualizarEstadoProducto(
            @PathVariable Long pedidoId,
            @PathVariable Long productoId,
            @Valid @RequestBody ActualizarEstadoProductoRequest request
    ) {
        return ResponseEntity.ok(pedidoService.actualizarEstadoProducto(pedidoId, productoId, request));
    }

    @PatchMapping("/{id}/entregar")
    public ResponseEntity<PedidoResponse> entregar(
            @PathVariable Long id,
            @Valid @RequestBody(required = false) EntregarPedidoRequest request
    ) {
        return ResponseEntity.ok(pedidoService.entregar(id, request));
    }

    @PatchMapping("/{id}/cancelar")
    public ResponseEntity<PedidoResponse> cancelar(@PathVariable Long id) {
        return ResponseEntity.ok(pedidoService.cancelar(id));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        pedidoService.eliminar(id);
        return ResponseEntity.noContent().build();
    }
}
