package com.spirosystem.services;

import com.spirosystem.dto.ActualizarTrabajoImpresionRequest;
import com.spirosystem.dto.BitacoraModeloEntryResponse;
import com.spirosystem.dto.TrabajoImpresionRequest;
import com.spirosystem.dto.TrabajoImpresionResponse;
import com.spirosystem.entities.Cliente;
import com.spirosystem.entities.Modelo;
import com.spirosystem.entities.Pedido;
import com.spirosystem.entities.PedidoProducto;
import com.spirosystem.entities.TrabajoImpresion;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.EstadoProducto;
import com.spirosystem.enums.EstadoTrabajo;
import com.spirosystem.enums.ResultadoBitacora;
import com.spirosystem.exceptions.BadRequestException;
import com.spirosystem.exceptions.BusinessRuleException;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.repository.ModeloRepository;
import com.spirosystem.repository.PedidoProductoRepository;
import com.spirosystem.repository.PedidoRepository;
import com.spirosystem.repository.TrabajoImpresionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * Cola operativa, transiciones de trabajos de impresion y bitacora tecnica por modelo (RN-TI-01..03, RN-MO-02).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class TrabajoImpresionService {

    private static final BigDecimal SENA_MINIMA_RATIO = new BigDecimal("0.50");

    private final TrabajoImpresionRepository trabajoImpresionRepository;
    private final PedidoProductoRepository pedidoProductoRepository;
    private final PedidoRepository pedidoRepository;
    private final ModeloRepository modeloRepository;

    public List<TrabajoImpresionResponse> listar(EstadoTrabajo estado, Long pedidoId, Long modeloId) {
        return trabajoImpresionRepository.findActivosConFiltros(estado, pedidoId, modeloId).stream()
                .map(this::toResponse)
                .toList();
    }

    public TrabajoImpresionResponse obtenerPorId(Long id) {
        return toResponse(findActiveTrabajo(id));
    }

    @Transactional
    public TrabajoImpresionResponse crear(TrabajoImpresionRequest request) {
        PedidoProducto producto = pedidoProductoRepository
                .findByIdAndActivoTrueAndPedidoActivoTrue(request.pedidoProductoId())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Producto de pedido activo no encontrado con id: " + request.pedidoProductoId()
                ));

        Pedido pedido = lockActivePedido(producto.getPedido().getId());
        validateItemAndOrderEditable(producto, pedido);

        EstadoTrabajo targetEstado = request.estado() != null ? request.estado() : EstadoTrabajo.PENDIENTE;
        List<TrabajoImpresion> existingJobs = trabajoImpresionRepository.findAllByPedidoProductoIdAndActivoTrue(producto.getId());
        TrabajoImpresion reusablePending = (existingJobs != null ? existingJobs : List.<TrabajoImpresion>of()).stream()
                .filter(this::isBlankPendingPlaceholder)
                .findFirst()
                .orElse(null);

        TrabajoImpresion trabajo;
        if (reusablePending != null) {
            trabajo = reusablePending;
            trabajo.setEstado(targetEstado);
            applyTechnicalFields(
                    trabajo,
                    request.tipoFilamento(),
                    request.cantidadFilamentoG(),
                    request.horasImpresion(),
                    request.resultadoBitacora(),
                    request.notasTecnicas(),
                    request.urlFotoResultado(),
                    false,
                    false,
                    false
            );
        } else {
            trabajo = TrabajoImpresion.builder()
                    .pedidoProducto(producto)
                    .estado(targetEstado)
                    .tipoFilamento(trimToNull(request.tipoFilamento()))
                    .cantidadFilamentoG(request.cantidadFilamentoG())
                    .horasImpresion(request.horasImpresion())
                    .resultadoBitacora(request.resultadoBitacora())
                    .notasTecnicas(trimToNull(request.notasTecnicas()))
                    .urlFotoResultado(trimToNull(request.urlFotoResultado()))
                    .build();
        }

        applyTransitionTimestamps(trabajo, targetEstado, request.fechaInicio(), request.fechaFin());
        sincronizarProductoYPedidoDesdeTrabajos(producto, pedido, trabajo, false);

        TrabajoImpresion saved = trabajoImpresionRepository.save(trabajo);
        pedidoRepository.save(pedido);
        return toResponse(saved);
    }

    @Transactional
    public TrabajoImpresionResponse actualizar(Long id, ActualizarTrabajoImpresionRequest request) {
        TrabajoImpresion trabajo = findActiveTrabajo(id);
        PedidoProducto producto = trabajo.getPedidoProducto();
        Pedido pedido = producto.getPedido();
        if (producto.getEstadoProducto() == EstadoProducto.CANCELADO || pedido.getEstado() == EstadoPedido.CANCELADO) {
            throw new BadRequestException("No se puede operar un trabajo en un pedido o producto cancelado");
        }

        if (request.estado() == null) {
            applyTechnicalFields(
                    trabajo,
                    request.tipoFilamento(),
                    request.cantidadFilamentoG(),
                    request.horasImpresion(),
                    request.resultadoBitacora(),
                    request.notasTecnicas(),
                    request.urlFotoResultado(),
                    Boolean.TRUE.equals(request.limpiarCantidadFilamentoG()),
                    Boolean.TRUE.equals(request.limpiarHorasImpresion()),
                    Boolean.TRUE.equals(request.limpiarResultadoBitacora())
            );
            if (request.fechaInicio() != null) {
                trabajo.setFechaInicio(request.fechaInicio());
            }
            if (request.fechaFin() != null) {
                trabajo.setFechaFin(request.fechaFin());
            }
            validateTimestampOrder(trabajo.getFechaInicio(), trabajo.getFechaFin());
            return toResponse(trabajoImpresionRepository.save(trabajo));
        }

        EstadoTrabajo targetEstado = request.estado();
        pedido = lockActivePedido(pedido.getId());
        if (producto.getEstadoProducto() == EstadoProducto.CANCELADO || pedido.getEstado() == EstadoPedido.CANCELADO) {
            throw new BadRequestException("No se puede operar un trabajo en un pedido o producto cancelado");
        }
        if (pedido.getEstado() == EstadoPedido.SOLICITADO) {
            throw new BadRequestException(
                    "No se puede cambiar el estado de un trabajo en un pedido en estado SOLICITADO; primero debe pasar a produccion"
            );
        }
        if (pedido.getEstado() == EstadoPedido.ENTREGADO) {
            if (targetEstado != trabajo.getEstado()) {
                throw new BadRequestException("No se puede cambiar el estado de un trabajo de un pedido ya entregado");
            }
            applyTechnicalFields(
                    trabajo,
                    request.tipoFilamento(),
                    request.cantidadFilamentoG(),
                    request.horasImpresion(),
                    request.resultadoBitacora(),
                    request.notasTecnicas(),
                    request.urlFotoResultado(),
                    Boolean.TRUE.equals(request.limpiarCantidadFilamentoG()),
                    Boolean.TRUE.equals(request.limpiarHorasImpresion()),
                    Boolean.TRUE.equals(request.limpiarResultadoBitacora())
            );
            return toResponse(trabajoImpresionRepository.save(trabajo));
        }

        applyTechnicalFields(
                trabajo,
                request.tipoFilamento(),
                request.cantidadFilamentoG(),
                request.horasImpresion(),
                request.resultadoBitacora(),
                request.notasTecnicas(),
                request.urlFotoResultado(),
                Boolean.TRUE.equals(request.limpiarCantidadFilamentoG()),
                Boolean.TRUE.equals(request.limpiarHorasImpresion()),
                Boolean.TRUE.equals(request.limpiarResultadoBitacora())
        );

        trabajo.setEstado(targetEstado);
        applyTransitionTimestamps(trabajo, targetEstado, request.fechaInicio(), request.fechaFin());
        sincronizarProductoYPedidoDesdeTrabajos(producto, pedido, trabajo, false);

        TrabajoImpresion saved = trabajoImpresionRepository.save(trabajo);
        pedidoRepository.save(pedido);
        return toResponse(saved);
    }

    @Transactional
    public void eliminar(Long id) {
        TrabajoImpresion trabajo = findActiveTrabajo(id);
        PedidoProducto producto = trabajo.getPedidoProducto();
        Pedido pedido = lockActivePedido(producto.getPedido().getId());

        trabajo.markDeleted();
        trabajoImpresionRepository.save(trabajo);

        if (pedido.getEstado() == EstadoPedido.ENTREGADO
                || pedido.getEstado() == EstadoPedido.CANCELADO
                || pedido.getEstado() == EstadoPedido.SOLICITADO
                || producto.getEstadoProducto() == EstadoProducto.CANCELADO) {
            return;
        }

        sincronizarProductoYPedidoDesdeTrabajos(producto, pedido, trabajo, true);
        pedidoProductoRepository.save(producto);
        pedidoRepository.save(pedido);
    }

    public List<BitacoraModeloEntryResponse> listarBitacoraPorModelo(Long modeloId, ResultadoBitacora resultado) {
        modeloRepository.findById(modeloId)
                .orElseThrow(() -> new ResourceNotFoundException("Modelo no encontrado con id: " + modeloId));

        return trabajoImpresionRepository.findBitacoraPorModelo(modeloId, resultado).stream()
                .map(this::toBitacoraEntry)
                .toList();
    }

    private TrabajoImpresion findActiveTrabajo(Long id) {
        return trabajoImpresionRepository.findByIdActivaConContexto(id)
                .orElseThrow(() -> new ResourceNotFoundException("Trabajo de impresion no encontrado con id: " + id));
    }

    private Pedido lockActivePedido(Long pedidoId) {
        return pedidoRepository.findByIdAndActivoTrueForUpdate(pedidoId)
                .orElseThrow(() -> new ResourceNotFoundException("Pedido activo no encontrado con id: " + pedidoId));
    }

    private void validateItemAndOrderEditable(PedidoProducto producto, Pedido pedido) {
        if (producto.getEstadoProducto() == EstadoProducto.CANCELADO) {
            throw new BadRequestException("No se puede operar un trabajo sobre un producto cancelado");
        }
        if (pedido.getEstado() == EstadoPedido.SOLICITADO) {
            throw new BadRequestException(
                    "No se puede operar un trabajo en un pedido en estado SOLICITADO; primero debe pasar a produccion"
            );
        }
        if (pedido.getEstado() == EstadoPedido.CANCELADO || pedido.getEstado() == EstadoPedido.ENTREGADO) {
            throw new BadRequestException(
                    "No se puede operar un trabajo en un pedido en estado " + pedido.getEstado()
            );
        }
    }

    private boolean isBlankPendingPlaceholder(TrabajoImpresion t) {
        return t.getEstado() == EstadoTrabajo.PENDIENTE
                && t.getFechaInicio() == null
                && t.getFechaFin() == null
                && t.getTipoFilamento() == null
                && t.getCantidadFilamentoG() == null
                && t.getHorasImpresion() == null
                && t.getResultadoBitacora() == null
                && t.getNotasTecnicas() == null
                && t.getUrlFotoResultado() == null;
    }

    private void applyTechnicalFields(
            TrabajoImpresion trabajo,
            String tipoFilamento,
            BigDecimal cantidadFilamentoG,
            BigDecimal horasImpresion,
            ResultadoBitacora resultadoBitacora,
            String notasTecnicas,
            String urlFotoResultado,
            boolean limpiarCantidadFilamentoG,
            boolean limpiarHorasImpresion,
            boolean limpiarResultadoBitacora
    ) {
        if (tipoFilamento != null) {
            trabajo.setTipoFilamento(trimToNull(tipoFilamento));
        }
        if (limpiarCantidadFilamentoG) {
            trabajo.setCantidadFilamentoG(null);
        } else if (cantidadFilamentoG != null) {
            trabajo.setCantidadFilamentoG(cantidadFilamentoG);
        }
        if (limpiarHorasImpresion) {
            trabajo.setHorasImpresion(null);
        } else if (horasImpresion != null) {
            trabajo.setHorasImpresion(horasImpresion);
        }
        if (limpiarResultadoBitacora) {
            trabajo.setResultadoBitacora(null);
        } else if (resultadoBitacora != null) {
            trabajo.setResultadoBitacora(resultadoBitacora);
        }
        if (notasTecnicas != null) {
            trabajo.setNotasTecnicas(trimToNull(notasTecnicas));
        }
        if (urlFotoResultado != null) {
            trabajo.setUrlFotoResultado(trimToNull(urlFotoResultado));
        }
    }

    private void applyTransitionTimestamps(
            TrabajoImpresion trabajo,
            EstadoTrabajo targetEstado,
            Instant requestedStart,
            Instant requestedEnd
    ) {
        Instant now = Instant.now();
        if (requestedStart != null) {
            trabajo.setFechaInicio(requestedStart);
        }
        switch (targetEstado) {
            case PENDIENTE -> trabajo.setFechaFin(null);
            case IMPRIMIENDO -> {
                if (trabajo.getFechaInicio() == null) {
                    trabajo.setFechaInicio(now);
                }
                trabajo.setFechaFin(null);
            }
            case IMPRESO -> {
                if (trabajo.getFechaInicio() == null) {
                    trabajo.setFechaInicio(now);
                }
                if (requestedEnd != null) {
                    trabajo.setFechaFin(requestedEnd);
                } else if (trabajo.getFechaFin() == null) {
                    trabajo.setFechaFin(now);
                }
            }
        }
        validateTimestampOrder(trabajo.getFechaInicio(), trabajo.getFechaFin());
    }

    private void validateTimestampOrder(Instant fechaInicio, Instant fechaFin) {
        if (fechaInicio != null && fechaFin != null && fechaFin.isBefore(fechaInicio)) {
            throw new BadRequestException("La fecha de fin no puede ser anterior a la fecha de inicio");
        }
    }

    private void sincronizarProductoYPedidoDesdeTrabajos(
            PedidoProducto producto,
            Pedido pedido,
            TrabajoImpresion currentTrabajo,
            boolean deletingCurrent
    ) {
        List<TrabajoImpresion> dbActivos = trabajoImpresionRepository
                .findAllByPedidoProductoIdAndActivoTrue(producto.getId());
        List<TrabajoImpresion> effective = new ArrayList<>();
        if (dbActivos != null) {
            for (TrabajoImpresion t : dbActivos) {
                if (t.isActivo() && (currentTrabajo.getId() == null || !currentTrabajo.getId().equals(t.getId()))) {
                    effective.add(t);
                }
            }
        }
        if (!deletingCurrent && currentTrabajo.isActivo()) {
            effective.add(currentTrabajo);
        }

        if (effective.stream().anyMatch(t -> t.getEstado() == EstadoTrabajo.IMPRIMIENDO)) {
            producto.setEstadoProducto(EstadoProducto.IMPRIMIENDO);
            if (pedido.getEstado() == EstadoPedido.REALIZADO) {
                pedido.setEstado(EstadoPedido.PENDIENTE_IMPRESION);
            }
        } else if (effective.stream().anyMatch(t -> t.getEstado() == EstadoTrabajo.PENDIENTE)) {
            if (producto.getEstadoProducto() != EstadoProducto.CANCELADO) {
                producto.setEstadoProducto(EstadoProducto.PENDIENTE_IMPRESION);
            }
            if (pedido.getEstado() == EstadoPedido.REALIZADO) {
                pedido.setEstado(EstadoPedido.PENDIENTE_IMPRESION);
            }
        } else if (effective.stream().anyMatch(t -> t.getEstado() == EstadoTrabajo.IMPRESO)) {
            producto.setEstadoProducto(EstadoProducto.REALIZADO);
            maybePromoteOrderToRealizado(pedido);
        } else {
            if (producto.getEstadoProducto() != EstadoProducto.CANCELADO) {
                producto.setEstadoProducto(EstadoProducto.PENDIENTE_IMPRESION);
            }
            if (pedido.getEstado() == EstadoPedido.REALIZADO) {
                pedido.setEstado(EstadoPedido.PENDIENTE_IMPRESION);
            }
        }
    }

    private void maybePromoteOrderToRealizado(Pedido pedido) {
        if (pedido.getEstado() != EstadoPedido.SOLICITADO && pedido.getEstado() != EstadoPedido.PENDIENTE_IMPRESION) {
            return;
        }
        List<PedidoProducto> vigentes = pedido.getProductos().stream()
                .filter(p -> p.isActivo() && p.getEstadoProducto() != EstadoProducto.CANCELADO)
                .toList();
        if (!vigentes.isEmpty() && vigentes.stream().allMatch(p -> p.getEstadoProducto() == EstadoProducto.REALIZADO)) {
            if (pedido.getEstado() == EstadoPedido.SOLICITADO) {
                validateMinimumDeposit(pedido);
            }
            pedido.setEstado(EstadoPedido.REALIZADO);
        }
    }

    private void validateMinimumDeposit(Pedido pedido) {
        if (pedido.isExcepcionSena()) {
            return;
        }
        BigDecimal montoTotal = pedido.getMontoTotal();
        BigDecimal montoPagado = pedido.getMontoPagado() != null ? pedido.getMontoPagado() : BigDecimal.ZERO;
        if (montoTotal == null || montoPagado.compareTo(montoTotal.multiply(SENA_MINIMA_RATIO)) < 0) {
            throw new BusinessRuleException(
                    "RN-PE-03",
                    "excepcionSena",
                    "La sena o monto pagado es menor al 50% sugerido del total; confirme excepcionSena para finalizar el pedido"
            );
        }
    }

    private TrabajoImpresionResponse toResponse(TrabajoImpresion t) {
        PedidoProducto pp = t.getPedidoProducto();
        Pedido p = pp.getPedido();
        Modelo modelo = pp.getModelo();
        return new TrabajoImpresionResponse(
                t.getId(),
                pp.getId(),
                pp.getDescripcionProducto(),
                pp.getEstadoProducto(),
                p.getId(),
                p.getNumeroPedido(),
                p.getEstado(),
                p.getFechaEstimada(),
                formatClienteDisplay(p.getCliente()),
                modelo != null ? modelo.getId() : null,
                modelo != null ? modelo.getNombre() : null,
                t.getEstado(),
                t.getTipoFilamento(),
                t.getCantidadFilamentoG(),
                t.getHorasImpresion(),
                t.getResultadoBitacora(),
                t.getNotasTecnicas(),
                t.getUrlFotoResultado(),
                t.getFechaInicio(),
                t.getFechaFin(),
                t.getCreatedAt(),
                t.getUpdatedAt()
        );
    }

    private BitacoraModeloEntryResponse toBitacoraEntry(TrabajoImpresion t) {
        PedidoProducto pp = t.getPedidoProducto();
        Pedido p = pp.getPedido();
        return new BitacoraModeloEntryResponse(
                t.getId(),
                p.getId(),
                p.getNumeroPedido(),
                pp.getId(),
                pp.getDescripcionProducto(),
                formatClienteDisplay(p.getCliente()),
                t.getEstado(),
                t.getResultadoBitacora(),
                t.getTipoFilamento(),
                t.getCantidadFilamentoG(),
                t.getHorasImpresion(),
                t.getNotasTecnicas(),
                t.getUrlFotoResultado(),
                t.getFechaInicio(),
                t.getFechaFin(),
                t.getCreatedAt()
        );
    }

    private String formatClienteDisplay(Cliente cliente) {
        if (cliente.getNombreCompleto() != null && !cliente.getNombreCompleto().isBlank()) {
            return cliente.getNombreCompleto();
        }
        return cliente.getApodo();
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
