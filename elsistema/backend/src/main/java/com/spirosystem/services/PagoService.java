package com.spirosystem.services;

import com.spirosystem.dto.PagoPedidoRequest;
import com.spirosystem.dto.PagoPedidoResponse;
import com.spirosystem.entities.PagoPedido;
import com.spirosystem.entities.Pedido;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.MedioPago;
import com.spirosystem.enums.TipoPago;
import com.spirosystem.exceptions.BadRequestException;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.repository.PagoPedidoRepository;
import com.spirosystem.repository.PedidoRepository;
import com.spirosystem.utils.BusinessTime;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Registro y anulacion logica de pagos con recalculo transaccional sobre Pedido (RN-PE-06).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PagoService {

    private static final long DEFAULT_ESTIMATED_DAYS = 14L;
    private static final BigDecimal SENA_MINIMA_RATIO = new BigDecimal("0.50");
    private static final BigDecimal MAX_MONTO = new BigDecimal("9999999999.99");

    private final PagoPedidoRepository pagoPedidoRepository;
    private final PedidoRepository pedidoRepository;

    public List<PagoPedidoResponse> listar(Long pedidoId) {
        Pedido pedido = findActivePedido(pedidoId);
        return pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(pedidoId).stream()
                .map(pago -> toResponse(pago, pedido))
                .toList();
    }

    @Transactional
    public PagoPedidoResponse registrar(Long pedidoId, PagoPedidoRequest request) {
        Pedido pedido = findActivePedidoForUpdate(pedidoId);
        if (pedido.getEstado() == EstadoPedido.CANCELADO) {
            throw new BadRequestException("No se pueden registrar pagos en un pedido cancelado");
        }
        if (request.medioPago() == MedioPago.MIXTO) {
            throw new BadRequestException("Cada pago individual debe registrarse como EFECTIVO o TRANSFERENCIA");
        }

        LocalDate fechaSenadoAnterior = pedido.getFechaSenado();
        LocalDate fechaPago = request.fechaPago() != null ? request.fechaPago() : BusinessTime.today();
        PagoPedido pago = PagoPedido.builder()
                .pedido(pedido)
                .tipo(request.tipo())
                .monto(request.monto())
                .medioPago(request.medioPago())
                .fechaPago(fechaPago)
                .observacion(trimToNull(request.observacion()))
                .build();

        PagoPedido saved = pagoPedidoRepository.save(pago);
        recalcularTotalesPedido(pedido, fechaSenadoAnterior);
        return toResponse(saved, pedido);
    }

    @Transactional
    public void anular(Long pedidoId, Long pagoId) {
        Pedido pedido = findActivePedidoForUpdate(pedidoId);
        if (pedido.getEstado() == EstadoPedido.CANCELADO) {
            throw new BadRequestException("No se pueden anular pagos en un pedido cancelado");
        }
        PagoPedido pago = pagoPedidoRepository.findByIdAndPedidoIdAndActivoTrue(pagoId, pedidoId)
                .orElseThrow(() -> new ResourceNotFoundException("Pago activo no encontrado con id: " + pagoId));

        List<PagoPedido> activos = pagoPedidoRepository
                .findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(pedidoId);
        List<PagoPedido> restantes = activos.stream()
                .filter(p -> !pagoId.equals(p.getId()))
                .toList();
        BigDecimal restanteSinEstePago = restantes.stream()
                .map(PagoPedido::getMonto)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        if (pedido.getEstado() == EstadoPedido.ENTREGADO
                && !pedido.isExcepcionEntrega()
                && pedido.getMontoTotal() != null
                && restanteSinEstePago.compareTo(pedido.getMontoTotal()) < 0) {
            throw new BadRequestException(
                    "No se puede anular un pago que dejaria saldo pendiente en un pedido ya entregado sin excepcion de entrega"
            );
        }
        if ((pedido.getEstado() == EstadoPedido.PENDIENTE_IMPRESION || pedido.getEstado() == EstadoPedido.REALIZADO)
                && !pedido.isExcepcionSena()
                && pedido.getMontoTotal() != null
                && restanteSinEstePago.compareTo(pedido.getMontoTotal().multiply(SENA_MINIMA_RATIO)) < 0) {
            throw new BadRequestException(
                    "No se puede anular un pago que dejaria la sena por debajo del 50% en un pedido en produccion sin excepcion de sena"
            );
        }

        LocalDate fechaSenadoAnterior = pedido.getFechaSenado();
        pago.markDeleted();
        pagoPedidoRepository.save(pago);
        recalcularTotalesPedido(pedido, fechaSenadoAnterior, restantes);
    }

    private void recalcularTotalesPedido(Pedido pedido, LocalDate fechaSenadoAnterior) {
        List<PagoPedido> activos = pagoPedidoRepository
                .findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(pedido.getId());
        recalcularTotalesPedido(pedido, fechaSenadoAnterior, activos);
    }

    private void recalcularTotalesPedido(Pedido pedido, LocalDate fechaSenadoAnterior, List<PagoPedido> activos) {
        BigDecimal totalPagado = activos.stream()
                .map(PagoPedido::getMonto)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalSena = activos.stream()
                .filter(p -> p.getTipo() == TipoPago.SENA)
                .map(PagoPedido::getMonto)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        if (totalPagado.compareTo(MAX_MONTO) > 0 || totalSena.compareTo(MAX_MONTO) > 0) {
            throw new BadRequestException("La suma de pagos supera el maximo permitido (9.999.999.999,99)");
        }

        LocalDate fechaSenado = activos.stream()
                .filter(p -> p.getTipo() == TipoPago.SENA)
                .map(PagoPedido::getFechaPago)
                .min(LocalDate::compareTo)
                .orElse(null);

        MedioPago medioConsolidado = resolveMedioConsolidado(activos);

        LocalDate fechaSaldado = null;
        if (pedido.getMontoTotal() != null && totalPagado.compareTo(pedido.getMontoTotal()) >= 0) {
            fechaSaldado = activos.stream()
                    .map(PagoPedido::getFechaPago)
                    .max(LocalDate::compareTo)
                    .orElse(BusinessTime.today());
        }

        pedido.setMontoPagado(totalPagado);
        pedido.setMontoSena(totalSena);
        pedido.setFechaSenado(fechaSenado);
        if (fechaSenado != null && pedido.getFechaEstimada() == null) {
            pedido.setFechaEstimada(fechaSenado.plusDays(DEFAULT_ESTIMATED_DAYS));
        } else if (fechaSenado == null
                && fechaSenadoAnterior != null
                && pedido.getEstado() == EstadoPedido.SOLICITADO
                && fechaSenadoAnterior.plusDays(DEFAULT_ESTIMATED_DAYS).equals(pedido.getFechaEstimada())) {
            pedido.setFechaEstimada(null);
        }
        pedido.setMedioPago(medioConsolidado);
        pedido.setFechaSaldado(fechaSaldado);

        pedidoRepository.save(pedido);
    }

    private MedioPago resolveMedioConsolidado(List<PagoPedido> activos) {
        Set<MedioPago> medios = activos.stream()
                .map(PagoPedido::getMedioPago)
                .collect(Collectors.toSet());
        if (medios.isEmpty()) {
            return null;
        }
        if (medios.size() == 1) {
            return medios.iterator().next();
        }
        return MedioPago.MIXTO;
    }

    private Pedido findActivePedido(Long pedidoId) {
        return pedidoRepository.findByIdAndActivoTrue(pedidoId)
                .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado con id: " + pedidoId));
    }

    private Pedido findActivePedidoForUpdate(Long pedidoId) {
        return pedidoRepository.findByIdAndActivoTrueForUpdate(pedidoId)
                .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado con id: " + pedidoId));
    }

    private PagoPedidoResponse toResponse(PagoPedido pago, Pedido pedido) {
        return new PagoPedidoResponse(
                pago.getId(),
                pedido.getId(),
                pago.getTipo(),
                pago.getMonto(),
                pago.getMedioPago(),
                pago.getFechaPago(),
                pago.getObservacion(),
                pedido.getMontoPagado(),
                computeSaldoPendiente(pedido.getMontoTotal(), pedido.getMontoPagado()),
                pedido.getMedioPago(),
                pedido.getFechaSaldado(),
                pago.getCreatedAt()
        );
    }

    private BigDecimal computeSaldoPendiente(BigDecimal montoTotal, BigDecimal montoPagado) {
        if (montoTotal == null) {
            return null;
        }
        BigDecimal pagado = montoPagado != null ? montoPagado : BigDecimal.ZERO;
        BigDecimal diff = montoTotal.subtract(pagado);
        return diff.compareTo(BigDecimal.ZERO) > 0 ? diff : BigDecimal.ZERO;
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
