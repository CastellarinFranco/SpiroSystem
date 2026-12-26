package com.spirosystem.services;

import com.spirosystem.dto.ClienteFrecuenteResponse;
import com.spirosystem.dto.ModeloMasVendidoResponse;
import com.spirosystem.dto.PendienteImpresionResponse;
import com.spirosystem.dto.SaldoPendienteResponse;
import com.spirosystem.entities.Cliente;
import com.spirosystem.entities.Modelo;
import com.spirosystem.entities.Pedido;
import com.spirosystem.entities.PedidoProducto;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.EstadoProducto;
import com.spirosystem.exceptions.BadRequestException;
import com.spirosystem.repository.PedidoProductoRepository;
import com.spirosystem.repository.PedidoRepository;
import com.spirosystem.utils.BusinessTime;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Consultas de solo lectura para rankings comerciales y tableros operativos.
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ReporteService {

    private final PedidoRepository pedidoRepository;
    private final PedidoProductoRepository pedidoProductoRepository;

    public List<ClienteFrecuenteResponse> clientesFrecuentes(
            LocalDate fechaDesde,
            LocalDate fechaHasta,
            Integer limit
    ) {
        validateRangeAndLimit(fechaDesde, fechaHasta, limit);

        Map<Long, ClienteAccumulator> byCliente = new HashMap<>();
        for (Pedido p : pedidoRepository.findAllActivosWithClienteOrderByFechaAndNumero()) {
            if (!p.isActivo() || p.getEstado() == EstadoPedido.CANCELADO) {
                continue;
            }
            Cliente c = p.getCliente();
            if (c == null || !c.isActivo()) {
                continue;
            }
            if (!withinDateRange(p.getFechaSolicitado(), fechaDesde, fechaHasta)) {
                continue;
            }

            byCliente.computeIfAbsent(c.getId(), ignored -> new ClienteAccumulator(c))
                    .addPedido(p);
        }

        var stream = byCliente.values().stream()
                .map(ClienteAccumulator::toResponse)
                .sorted(Comparator
                        .comparingLong(ClienteFrecuenteResponse::cantidadPedidos).reversed()
                        .thenComparing(ClienteFrecuenteResponse::montoTotalFacturado, Comparator.reverseOrder())
                        .thenComparing(ClienteFrecuenteResponse::clienteDisplay, String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(ClienteFrecuenteResponse::clienteId));

        if (limit != null) {
            stream = stream.limit(limit);
        }
        return stream.toList();
    }

    public List<ModeloMasVendidoResponse> modelosMasVendidos(
            LocalDate fechaDesde,
            LocalDate fechaHasta,
            Integer limit
    ) {
        validateRangeAndLimit(fechaDesde, fechaHasta, limit);

        Map<Long, ModeloAccumulator> byModelo = new HashMap<>();
        for (PedidoProducto item : pedidoProductoRepository.findAllActivosConPedidoClienteYModelo()) {
            if (!item.isActivo() || item.getEstadoProducto() == EstadoProducto.CANCELADO) {
                continue;
            }
            Pedido p = item.getPedido();
            if (p == null || !p.isActivo() || p.getEstado() == EstadoPedido.CANCELADO) {
                continue;
            }
            Modelo m = item.getModelo();
            if (m == null || !m.isActivo()) {
                continue;
            }
            if (!withinDateRange(p.getFechaSolicitado(), fechaDesde, fechaHasta)) {
                continue;
            }

            byModelo.computeIfAbsent(m.getId(), ignored -> new ModeloAccumulator(m))
                    .addItem(item, p.getId());
        }

        var stream = byModelo.values().stream()
                .map(ModeloAccumulator::toResponse)
                .sorted(Comparator
                        .comparingLong(ModeloMasVendidoResponse::unidadesVendidas).reversed()
                        .thenComparing(ModeloMasVendidoResponse::ingresosGenerados, Comparator.reverseOrder())
                        .thenComparing(ModeloMasVendidoResponse::nombre, String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(ModeloMasVendidoResponse::modeloId));

        if (limit != null) {
            stream = stream.limit(limit);
        }
        return stream.toList();
    }

    public List<PendienteImpresionResponse> pendientesImpresion() {
        LocalDate hoy = BusinessTime.today();
        return pedidoProductoRepository.findAllActivosConPedidoClienteYModelo().stream()
                .filter(PedidoProducto::isActivo)
                .filter(item -> item.getEstadoProducto() == EstadoProducto.PENDIENTE_IMPRESION
                        || item.getEstadoProducto() == EstadoProducto.IMPRIMIENDO)
                .filter(item -> {
                    Pedido p = item.getPedido();
                    return p != null
                            && p.isActivo()
                            && p.getEstado() != EstadoPedido.CANCELADO
                            && p.getEstado() != EstadoPedido.ENTREGADO;
                })
                .sorted(Comparator
                        .comparing((PedidoProducto item) -> item.getPedido().getFechaEstimada(),
                                Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(item -> item.getPedido().getNumeroPedido(),
                                Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(PedidoProducto::getId))
                .map(item -> toPendienteImpresionResponse(item, hoy))
                .toList();
    }

    public List<SaldoPendienteResponse> saldosPendientes() {
        return pedidoRepository.findAllActivosWithClienteOrderByFechaAndNumero().stream()
                .filter(Pedido::isActivo)
                .filter(p -> p.getEstado() != EstadoPedido.CANCELADO)
                .filter(this::hasPendingBalanceOrQuote)
                .sorted(Comparator
                        .comparing(Pedido::getFechaEstimada, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(Pedido::getNumeroPedido, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(this::toSaldoPendienteResponse)
                .toList();
    }

    private void validateRangeAndLimit(LocalDate fechaDesde, LocalDate fechaHasta, Integer limit) {
        if (fechaDesde != null && fechaHasta != null && fechaDesde.isAfter(fechaHasta)) {
            throw new BadRequestException("La fecha desde no puede ser posterior a la fecha hasta");
        }
        if (limit != null && limit <= 0) {
            throw new BadRequestException("El limite de resultados debe ser mayor a cero");
        }
    }

    private boolean withinDateRange(LocalDate date, LocalDate desde, LocalDate hasta) {
        if (date == null) {
            return desde == null && hasta == null;
        }
        if (desde != null && date.isBefore(desde)) {
            return false;
        }
        if (hasta != null && date.isAfter(hasta)) {
            return false;
        }
        return true;
    }

    private boolean hasPendingBalanceOrQuote(Pedido p) {
        if (p.getMontoTotal() == null) {
            return true;
        }
        BigDecimal pagado = defaultZero(p.getMontoPagado());
        return pagado.compareTo(p.getMontoTotal()) < 0;
    }

    private PendienteImpresionResponse toPendienteImpresionResponse(PedidoProducto item, LocalDate hoy) {
        Pedido p = item.getPedido();
        Modelo m = item.getModelo();
        LocalDate estimada = p.getFechaEstimada();
        boolean atrasado = estimada != null && estimada.isBefore(hoy);

        return new PendienteImpresionResponse(
                item.getId(),
                p.getId(),
                p.getNumeroPedido(),
                p.getCliente().getId(),
                formatClienteDisplay(p.getCliente()),
                m != null ? m.getId() : null,
                m != null ? m.getNombre() : null,
                item.getDescripcionProducto(),
                item.getCantidad(),
                item.getEstadoProducto(),
                estimada,
                atrasado
        );
    }

    private SaldoPendienteResponse toSaldoPendienteResponse(Pedido p) {
        boolean aCotizar = p.getMontoTotal() == null;
        BigDecimal pagado = defaultZero(p.getMontoPagado());
        BigDecimal saldo = null;
        if (!aCotizar) {
            BigDecimal diff = p.getMontoTotal().subtract(pagado);
            saldo = diff.compareTo(BigDecimal.ZERO) > 0 ? diff : BigDecimal.ZERO;
        }
        return new SaldoPendienteResponse(
                p.getId(),
                p.getNumeroPedido(),
                p.getCliente().getId(),
                formatClienteDisplay(p.getCliente()),
                p.getEstado(),
                p.getFechaSolicitado(),
                p.getFechaEstimada(),
                p.getMontoTotal(),
                pagado,
                saldo,
                aCotizar,
                p.isExcepcionEntrega(),
                p.getNotasExcepcion()
        );
    }

    private static String formatClienteDisplay(Cliente cliente) {
        if (cliente.getNombreCompleto() != null && !cliente.getNombreCompleto().isBlank()) {
            return cliente.getNombreCompleto().trim();
        }
        if (cliente.getApodo() != null && !cliente.getApodo().isBlank()) {
            return cliente.getApodo().trim();
        }
        return "Sin nombre";
    }

    private static BigDecimal defaultZero(BigDecimal val) {
        return val != null ? val : BigDecimal.ZERO;
    }

    private static final class ClienteAccumulator {
        private final Cliente cliente;
        private long cantidadPedidos;
        private BigDecimal facturado = BigDecimal.ZERO;
        private BigDecimal pagado = BigDecimal.ZERO;
        private LocalDate ultimoPedido;

        private ClienteAccumulator(Cliente cliente) {
            this.cliente = cliente;
        }

        private void addPedido(Pedido p) {
            cantidadPedidos += 1;
            if (p.getMontoTotal() != null) {
                facturado = facturado.add(p.getMontoTotal());
            }
            pagado = pagado.add(defaultZero(p.getMontoPagado()));
            LocalDate f = p.getFechaSolicitado();
            if (f != null && (ultimoPedido == null || f.isAfter(ultimoPedido))) {
                ultimoPedido = f;
            }
        }

        private ClienteFrecuenteResponse toResponse() {
            return new ClienteFrecuenteResponse(
                    cliente.getId(),
                    formatClienteDisplay(cliente),
                    cliente.getWhatsapp(),
                    cliente.getInstagram(),
                    cantidadPedidos,
                    facturado,
                    pagado,
                    ultimoPedido
            );
        }
    }

    private static final class ModeloAccumulator {
        private final Modelo modelo;
        private long unidadesVendidas;
        private final Set<Long> pedidoIds = new HashSet<>();
        private BigDecimal ingresos = BigDecimal.ZERO;

        private ModeloAccumulator(Modelo modelo) {
            this.modelo = modelo;
        }

        private void addItem(PedidoProducto item, Long pedidoId) {
            int qty = item.getCantidad() != null ? item.getCantidad() : 0;
            unidadesVendidas += qty;
            if (pedidoId != null) {
                pedidoIds.add(pedidoId);
            }
            if (item.getPrecioUnitario() != null && qty > 0) {
                ingresos = ingresos.add(item.getPrecioUnitario().multiply(BigDecimal.valueOf(qty)));
            }
        }

        private ModeloMasVendidoResponse toResponse() {
            return new ModeloMasVendidoResponse(
                    modelo.getId(),
                    modelo.getNombre(),
                    modelo.getCategoria(),
                    unidadesVendidas,
                    pedidoIds.size(),
                    ingresos
            );
        }
    }
}
