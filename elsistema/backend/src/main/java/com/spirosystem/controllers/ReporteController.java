package com.spirosystem.controllers;

import com.spirosystem.dto.ClienteFrecuenteResponse;
import com.spirosystem.dto.ModeloMasVendidoResponse;
import com.spirosystem.dto.PendienteImpresionResponse;
import com.spirosystem.dto.SaldoPendienteResponse;
import com.spirosystem.services.ReporteService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

/**
 * Endpoints REST de solo lectura para reportes comerciales y operativos.
 */
@RestController
@RequestMapping("/api/v1/reportes")
@RequiredArgsConstructor
public class ReporteController {

    private final ReporteService reporteService;

    @GetMapping("/clientes-frecuentes")
    public ResponseEntity<List<ClienteFrecuenteResponse>> clientesFrecuentes(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fechaDesde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fechaHasta,
            @RequestParam(required = false) Integer limit
    ) {
        return ResponseEntity.ok(reporteService.clientesFrecuentes(fechaDesde, fechaHasta, limit));
    }

    @GetMapping("/modelos-mas-vendidos")
    public ResponseEntity<List<ModeloMasVendidoResponse>> modelosMasVendidos(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fechaDesde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fechaHasta,
            @RequestParam(required = false) Integer limit
    ) {
        return ResponseEntity.ok(reporteService.modelosMasVendidos(fechaDesde, fechaHasta, limit));
    }

    @GetMapping("/pendientes-impresion")
    public ResponseEntity<List<PendienteImpresionResponse>> pendientesImpresion() {
        return ResponseEntity.ok(reporteService.pendientesImpresion());
    }

    @GetMapping("/saldos-pendientes")
    public ResponseEntity<List<SaldoPendienteResponse>> saldosPendientes() {
        return ResponseEntity.ok(reporteService.saldosPendientes());
    }
}
