package com.spirosystem.services;

import com.spirosystem.dto.ActualizarEstadoProductoRequest;
import com.spirosystem.dto.EntregarPedidoRequest;
import com.spirosystem.dto.PageResponse;
import com.spirosystem.dto.PedidoContadoresResponse;
import com.spirosystem.dto.PedidoProductoRequest;
import com.spirosystem.dto.PedidoProductoResponse;
import com.spirosystem.dto.PedidoRequest;
import com.spirosystem.dto.PedidoResponse;
import com.spirosystem.dto.PedidoResumenResponse;
import com.spirosystem.entities.Cliente;
import com.spirosystem.entities.Modelo;
import com.spirosystem.entities.PagoPedido;
import com.spirosystem.entities.Pedido;
import com.spirosystem.entities.PedidoProducto;
import com.spirosystem.entities.TrabajoImpresion;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.EstadoProducto;
import com.spirosystem.enums.EstadoTrabajo;
import com.spirosystem.enums.MedioPago;
import com.spirosystem.enums.TipoPago;
import com.spirosystem.exceptions.BadRequestException;
import com.spirosystem.exceptions.BusinessRuleException;
import com.spirosystem.exceptions.ConflictException;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.repository.ClienteRepository;
import com.spirosystem.repository.ModeloRepository;
import com.spirosystem.repository.PagoPedidoRepository;
import com.spirosystem.repository.PedidoProductoRepository;
import com.spirosystem.repository.PedidoRepository;
import com.spirosystem.repository.TrabajoImpresionRepository;
import com.spirosystem.utils.BusinessTime;
import com.spirosystem.utils.SearchNormalizer;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Reglas comerciales, calculo de fechas/totales y baja logica de pedidos multi-producto (RN-PE-01..08).
 */
@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class PedidoService {

    private static final BigDecimal SENA_MINIMA_RATIO = new BigDecimal("0.50");
    private static final BigDecimal MAX_MONTO = new BigDecimal("9999999999.99");
    private static final long DEFAULT_ESTIMATED_DAYS = 14L;
    private static final long MIN_DELIVERY_DAYS = 7L;
    private static final long MAX_DELIVERY_DAYS = 30L;
    private static final int MAX_PAGE_SIZE = 50;
    private static final Set<String> ALLOWED_QUICK_FILTERS = Set.of(
            "EN_CONSULTA", "POR_IMPRIMIR", "SALDO_PENDIENTE", "ENTREGAS_SEMANA", "ATRASADOS", "ELIMINADOS"
    );
    private static final Set<String> ALLOWED_SALDO_FILTERS = Set.of("con_saldo", "saldado");
    private static final Set<String> ALLOWED_ORDENES = Set.of(
            "fecha_desc", "fecha_asc", "entrega_asc", "monto_desc", "monto_asc", "estado"
    );

    private final PedidoRepository pedidoRepository;
    private final PedidoProductoRepository pedidoProductoRepository;
    private final PagoPedidoRepository pagoPedidoRepository;
    private final ClienteRepository clienteRepository;
    private final ModeloRepository modeloRepository;
    private final TrabajoImpresionRepository trabajoImpresionRepository;

    public List<PedidoResumenResponse> listar(EstadoPedido estado, Long clienteId, String q, String filtro) {
        String normalizedQuery = trimToNull(q);
        String normalizedFiltro = trimToNull(filtro);
        if (normalizedFiltro != null && !ALLOWED_QUICK_FILTERS.contains(normalizedFiltro.toUpperCase(Locale.ROOT))) {
            throw new BadRequestException("Filtro rapido no soportado: " + filtro);
        }
        LocalDate hoy = BusinessTime.today();

        List<Pedido> source = clienteId != null
                ? pedidoRepository.findAllActivosByClienteIdOrderByFechaAndNumero(clienteId)
                : pedidoRepository.findAllActivosOrderByFechaAndNumero();
        return source.stream()
                .filter(p -> estado == null || p.getEstado() == estado)
                .filter(p -> clienteId == null || p.getCliente().getId().equals(clienteId))
                .filter(p -> matchesSearch(p, normalizedQuery))
                .filter(p -> matchesQuickFilter(p, normalizedFiltro, hoy))
                .map(this::toResumenResponse)
                .toList();
    }

    public PageResponse<PedidoResumenResponse> listarPaginado(
            int page,
            int size,
            EstadoPedido estado,
            Long clienteId,
            String q,
            String filtro,
            String saldo,
            MedioPago medioPago,
            String orden
    ) {
        if (page < 0) {
            throw new BadRequestException("El numero de pagina no puede ser negativo");
        }
        if (size <= 0 || size > MAX_PAGE_SIZE) {
            throw new BadRequestException("El tamano de pagina debe estar entre 1 y " + MAX_PAGE_SIZE);
        }

        String normalizedFiltro = trimToNull(filtro);
        String filtroUpper = normalizedFiltro != null ? normalizedFiltro.toUpperCase(Locale.ROOT) : "";
        if (!filtroUpper.isEmpty() && !ALLOWED_QUICK_FILTERS.contains(filtroUpper)) {
            throw new BadRequestException("Filtro rapido no soportado: " + filtro);
        }

        String normalizedSaldo = trimToNull(saldo);
        String saldoLower = normalizedSaldo != null ? normalizedSaldo.toLowerCase(Locale.ROOT) : "";
        if (!saldoLower.isEmpty() && !ALLOWED_SALDO_FILTERS.contains(saldoLower)) {
            throw new BadRequestException("Filtro de saldo no soportado: " + saldo);
        }

        String normalizedOrden = trimToNull(orden);
        String ordenLower = normalizedOrden != null ? normalizedOrden.toLowerCase(Locale.ROOT) : "fecha_desc";
        if (!ALLOWED_ORDENES.contains(ordenLower)) {
            throw new BadRequestException("Orden no soportado: " + orden);
        }

        String qLower = SearchNormalizer.normalizeForLike(q);
        LocalDate hoy = BusinessTime.today();

        if ("ELIMINADOS".equals(filtroUpper)) {
            Page<Long> idPage = pedidoRepository.findIdsEliminadosPaginados(qLower, PageRequest.of(page, size));
            if (idPage.isEmpty()) {
                return new PageResponse<>(
                        List.of(),
                        idPage.getNumber(),
                        idPage.getSize(),
                        idPage.getTotalElements(),
                        idPage.getTotalPages(),
                        idPage.isFirst(),
                        idPage.isLast()
                );
            }
            Map<Long, Pedido> byId = pedidoRepository.findAllByIdsWithClienteAndProductos(idPage.getContent()).stream()
                    .collect(Collectors.toMap(Pedido::getId, Function.identity()));
            List<PedidoResumenResponse> content = idPage.getContent().stream()
                    .map(byId::get)
                    .filter(p -> p != null)
                    .map(this::toEliminadoResumenResponse)
                    .toList();
            return new PageResponse<>(
                    content,
                    idPage.getNumber(),
                    idPage.getSize(),
                    idPage.getTotalElements(),
                    idPage.getTotalPages(),
                    idPage.isFirst(),
                    idPage.isLast()
            );
        }

        Page<Long> idPage = pedidoRepository.findIdsActivosPaginados(
                estado,
                clienteId,
                medioPago,
                saldoLower,
                filtroUpper,
                qLower,
                ordenLower,
                hoy,
                hoy.plusDays(7),
                PageRequest.of(page, size)
        );
        if (idPage.isEmpty()) {
            return new PageResponse<>(
                    List.of(),
                    idPage.getNumber(),
                    idPage.getSize(),
                    idPage.getTotalElements(),
                    idPage.getTotalPages(),
                    idPage.isFirst(),
                    idPage.isLast()
            );
        }

        Map<Long, Pedido> byId = pedidoRepository.findAllByIdsWithClienteAndProductos(idPage.getContent()).stream()
                .collect(Collectors.toMap(Pedido::getId, Function.identity()));
        List<PedidoResumenResponse> content = idPage.getContent().stream()
                .map(byId::get)
                .filter(p -> p != null)
                .map(this::toResumenResponse)
                .toList();

        return new PageResponse<>(
                content,
                idPage.getNumber(),
                idPage.getSize(),
                idPage.getTotalElements(),
                idPage.getTotalPages(),
                idPage.isFirst(),
                idPage.isLast()
        );
    }

    public PedidoContadoresResponse obtenerContadores() {
        LocalDate hoy = BusinessTime.today();
        return pedidoRepository.obtenerContadoresActivos(hoy, hoy.plusDays(7));
    }

    public PedidoResponse obtenerPorId(Long id) {
        Pedido pedido = pedidoRepository.findByIdActivaConDetalle(id)
                .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado con id: " + id));
        return toDetailResponse(pedido);
    }

    public PedidoResponse obtenerEliminadoPorId(Long id) {
        Pedido pedido = pedidoRepository.findByIdEliminadoConDetalle(id)
                .orElseThrow(() -> new ResourceNotFoundException("Pedido eliminado no encontrado con id: " + id));
        return toEliminadoDetailResponse(pedido);
    }

    @Transactional
    public PedidoResponse crear(PedidoRequest request) {
        Cliente cliente = findActiveCliente(request.clienteId());
        Integer numeroPedido = resolveNumeroPedidoForCreate(request.numeroPedido());

        Pedido pedido = Pedido.builder()
                .numeroPedido(numeroPedido)
                .cliente(cliente)
                .build();

        InitialPaymentPlan initialPaymentPlan = applyRequestToPedido(pedido, request, true);
        Pedido saved = pedidoRepository.save(pedido);
        if (initialPaymentPlan != null) {
            persistirPagosIniciales(saved, initialPaymentPlan);
        }
        syncTrabajosForPedido(saved);
        return toDetailResponse(saved);
    }

    @Transactional
    public PedidoResponse actualizar(Long id, PedidoRequest request) {
        Pedido pedido = findActivePedidoForUpdate(id);
        if (pedido.getEstado() == EstadoPedido.CANCELADO || pedido.getEstado() == EstadoPedido.ENTREGADO) {
            throw new BadRequestException("No se puede editar un pedido en estado " + pedido.getEstado());
        }
        if (pedido.getEstado() == EstadoPedido.REALIZADO && request.estado() == EstadoPedido.CANCELADO) {
            throw new BadRequestException("No se puede cancelar un pedido en estado REALIZADO");
        }
        if (pedido.getEstado() == EstadoPedido.SOLICITADO && request.estado() == EstadoPedido.ENTREGADO) {
            throw new BadRequestException(
                    "No se puede pasar un pedido en estado SOLICITADO directamente a ENTREGADO"
            );
        }
        Cliente cliente = findActiveCliente(request.clienteId());

        if (request.numeroPedido() != null && !request.numeroPedido().equals(pedido.getNumeroPedido())) {
            if (pedidoRepository.existsByNumeroPedidoAndIdNot(request.numeroPedido(), id)) {
                throw new ConflictException("Ya existe un pedido con el numero: " + request.numeroPedido());
            }
            pedido.setNumeroPedido(request.numeroPedido());
        }
        pedido.setCliente(cliente);

        applyRequestToPedido(pedido, request, false);
        if (pedido.getEstado() == EstadoPedido.PENDIENTE_IMPRESION) {
            maybePromoteOrderToRealizado(pedido);
        }
        Pedido saved = pedidoRepository.save(pedido);
        syncTrabajosForPedido(saved);
        return toDetailResponse(saved);
    }

    @Transactional
    public PedidoResponse actualizarEstadoProducto(
            Long pedidoId,
            Long productoId,
            ActualizarEstadoProductoRequest request
    ) {
        Pedido pedido = findActivePedidoForUpdate(pedidoId);
        if (pedido.getEstado() == EstadoPedido.CANCELADO || pedido.getEstado() == EstadoPedido.ENTREGADO) {
            throw new BadRequestException("No se puede cambiar el estado de productos en un pedido " + pedido.getEstado());
        }

        PedidoProducto producto = pedidoProductoRepository.findByIdAndPedidoIdAndActivoTrue(productoId, pedidoId)
                .orElseThrow(() -> new ResourceNotFoundException("Producto de pedido no encontrado con id: " + productoId));

        EstadoProducto previousEstado = producto.getEstadoProducto();
        EstadoProducto nextEstado = request.estadoProducto();

        if (nextEstado == EstadoProducto.CANCELADO && previousEstado != EstadoProducto.CANCELADO) {
            long remainingActive = pedido.getProductos().stream()
                    .filter(p -> p.isActivo()
                            && p.getEstadoProducto() != EstadoProducto.CANCELADO
                            && !p.getId().equals(producto.getId()))
                    .count();
            if (remainingActive == 0) {
                throw new BadRequestException(
                        "No se puede cancelar el ultimo producto activo del pedido; cancele el pedido completo"
                );
            }
        }

        EstadoPedido previousOrderEstado = pedido.getEstado();
        producto.setEstadoProducto(nextEstado);
        if (previousEstado != nextEstado
                && (previousEstado == EstadoProducto.CANCELADO
                || nextEstado == EstadoProducto.CANCELADO)) {
            BigDecimal recalculatedTotal = resolveMontoTotal(null, pedido.getProductos());
            if (recalculatedTotal != null) {
                pedido.setMontoTotal(recalculatedTotal);
            } else if (previousEstado == EstadoProducto.CANCELADO && producto.getPrecioUnitario() == null) {
                pedido.setMontoTotal(null);
            }
            pedido.setFechaSaldado(resolveFechaSaldadoForUpdate(
                    pedido,
                    pedido.getMontoTotal(),
                    defaultZero(pedido.getMontoPagado())
            ));
        }

        if (previousOrderEstado == EstadoPedido.SOLICITADO
                && (nextEstado == EstadoProducto.PENDIENTE_IMPRESION
                || nextEstado == EstadoProducto.IMPRIMIENDO
                || nextEstado == EstadoProducto.REALIZADO)) {
            validateMinimumDeposit(
                    pedido.getMontoTotal(),
                    defaultZero(pedido.getMontoPagado()),
                    pedido.isExcepcionSena()
            );
            pedido.setEstado(EstadoPedido.PENDIENTE_IMPRESION);
            if (pedido.getFechaEstimada() == null) {
                LocalDate fechaBase = pedido.getFechaSenado() != null
                        ? pedido.getFechaSenado()
                        : (pedido.getFechaSolicitado() != null ? pedido.getFechaSolicitado() : BusinessTime.today());
                pedido.setFechaEstimada(fechaBase.plusDays(DEFAULT_ESTIMATED_DAYS));
            }
        } else if (previousEstado == EstadoProducto.CANCELADO
                && nextEstado != EstadoProducto.CANCELADO
                && (previousOrderEstado == EstadoPedido.PENDIENTE_IMPRESION
                || previousOrderEstado == EstadoPedido.REALIZADO)) {
            validateMinimumDeposit(
                    pedido.getMontoTotal(),
                    defaultZero(pedido.getMontoPagado()),
                    pedido.isExcepcionSena()
            );
        }

        if (pedido.getEstado() == EstadoPedido.REALIZADO) {
            if (nextEstado == EstadoProducto.PENDIENTE_IMPRESION
                    || nextEstado == EstadoProducto.IMPRIMIENDO) {
                pedido.setEstado(EstadoPedido.PENDIENTE_IMPRESION);
            } else if (nextEstado == EstadoProducto.SOLICITADO || nextEstado == EstadoProducto.CANCELADO) {
                boolean allSolicitado = pedido.getProductos().stream()
                        .filter(p -> p.isActivo() && p.getEstadoProducto() != EstadoProducto.CANCELADO)
                        .allMatch(p -> p.getEstadoProducto() == EstadoProducto.SOLICITADO);
                pedido.setEstado(allSolicitado ? EstadoPedido.SOLICITADO : EstadoPedido.PENDIENTE_IMPRESION);
            }
        } else if (pedido.getEstado() == EstadoPedido.PENDIENTE_IMPRESION
                && (nextEstado == EstadoProducto.SOLICITADO || nextEstado == EstadoProducto.CANCELADO)) {
            boolean allSolicitado = pedido.getProductos().stream()
                    .filter(p -> p.isActivo() && p.getEstadoProducto() != EstadoProducto.CANCELADO)
                    .allMatch(p -> p.getEstadoProducto() == EstadoProducto.SOLICITADO);
            if (allSolicitado) {
                pedido.setEstado(EstadoPedido.SOLICITADO);
            }
        }
        maybePromoteOrderToRealizado(pedido);

        Pedido saved = pedidoRepository.save(pedido);
        syncTrabajosForPedido(saved);
        return toDetailResponse(saved);
    }

    @Transactional
    public PedidoResponse entregar(Long id, EntregarPedidoRequest request) {
        Pedido pedido = findActivePedidoForUpdate(id);
        if (pedido.getEstado() == EstadoPedido.CANCELADO) {
            throw new BadRequestException("No se puede entregar un pedido cancelado");
        }
        if (pedido.getEstado() == EstadoPedido.ENTREGADO) {
            throw new BadRequestException("El pedido ya se encuentra entregado");
        }
        if (pedido.getEstado() == EstadoPedido.SOLICITADO) {
            throw new BadRequestException(
                    "No se puede entregar un pedido en estado SOLICITADO; primero debe pasar a produccion"
            );
        }

        boolean excepcionEntrega = request != null && request.excepcionEntrega();
        boolean efectivoExcepcion = excepcionEntrega || pedido.isExcepcionEntrega();
        validateDeliveryBalance(pedido.getMontoTotal(), pedido.getMontoPagado(), efectivoExcepcion);

        pedido.setEstado(EstadoPedido.ENTREGADO);
        pedido.setExcepcionEntrega(efectivoExcepcion);
        LocalDate fechaEntregado = request != null && request.fechaEntregado() != null
                ? request.fechaEntregado()
                : BusinessTime.today();
        pedido.setFechaEntregado(fechaEntregado);
        if (request != null && trimToNull(request.notasExcepcion()) != null) {
            pedido.setNotasExcepcion(mergeExceptionNotes(pedido.getNotasExcepcion(), trimToNull(request.notasExcepcion())));
        }
        for (PedidoProducto producto : pedido.getProductos()) {
            if (producto.isActivo() && producto.getEstadoProducto() != EstadoProducto.CANCELADO) {
                producto.setEstadoProducto(EstadoProducto.REALIZADO);
            }
        }

        Pedido saved = pedidoRepository.save(pedido);
        syncTrabajosForPedido(saved);
        return toDetailResponse(saved);
    }

    @Transactional
    public PedidoResponse cancelar(Long id) {
        Pedido pedido = findActivePedidoForUpdate(id);
        if (pedido.getEstado() == EstadoPedido.ENTREGADO || pedido.getEstado() == EstadoPedido.REALIZADO) {
            throw new BadRequestException("No se puede cancelar un pedido en estado " + pedido.getEstado());
        }

        pedido.setEstado(EstadoPedido.CANCELADO);
        for (PedidoProducto producto : pedido.getProductos()) {
            if (producto.isActivo()) {
                producto.setEstadoProducto(EstadoProducto.CANCELADO);
            }
        }
        Pedido saved = pedidoRepository.save(pedido);
        syncTrabajosForPedido(saved);
        return toDetailResponse(saved);
    }

    @Transactional
    public void eliminar(Long id) {
        Pedido pedido = findActivePedidoForUpdate(id);
        Integer deletedNumero = pedido.getNumeroPedido();
        pedido.setNumeroPedido(null);
        pedido.setEstado(EstadoPedido.CANCELADO);
        pedido.markDeleted();
        for (PedidoProducto producto : pedido.getProductos()) {
            if (producto.isActivo()) {
                producto.setEstadoProducto(EstadoProducto.CANCELADO);
                producto.markDeleted();
            }
        }
        List<TrabajoImpresion> trabajosActivos = trabajoImpresionRepository
                .findAllByPedidoProductoPedidoIdAndActivoTrue(id);
        if (trabajosActivos != null && !trabajosActivos.isEmpty()) {
            trabajosActivos.forEach(TrabajoImpresion::markDeleted);
            trabajoImpresionRepository.saveAll(trabajosActivos);
        }
        List<PagoPedido> pagosActivos = pagoPedidoRepository
                .findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(id);
        if (pagosActivos != null && !pagosActivos.isEmpty()) {
            pagosActivos.forEach(PagoPedido::markDeleted);
            pagoPedidoRepository.saveAll(pagosActivos);
        }
        pedidoRepository.saveAndFlush(pedido);
        if (deletedNumero != null) {
            pedidoRepository.desplazarNumerosPosteriores(deletedNumero);
            pedidoRepository.compactarNumerosDesplazados();
        }
    }

    private InitialPaymentPlan applyRequestToPedido(Pedido pedido, PedidoRequest request, boolean isCreate) {
        EstadoPedido previousEstado = !isCreate ? pedido.getEstado() : null;
        EstadoPedido targetEstado = request.estado() != null
                ? request.estado()
                : (isCreate ? EstadoPedido.SOLICITADO : pedido.getEstado());

        LocalDate previousFechaBase = !isCreate
                ? (pedido.getFechaSenado() != null ? pedido.getFechaSenado() : pedido.getFechaSolicitado())
                : null;
        boolean previousExcepcionPlazo = !isCreate && pedido.isExcepcionPlazo();

        LocalDate fechaSolicitado = request.fechaSolicitado() != null
                ? request.fechaSolicitado()
                : (pedido.getFechaSolicitado() != null ? pedido.getFechaSolicitado() : BusinessTime.today());
        pedido.setFechaSolicitado(fechaSolicitado);

        syncProductos(pedido, request.productos(), targetEstado);
        if (targetEstado == EstadoPedido.CANCELADO) {
            for (PedidoProducto producto : pedido.getProductos()) {
                if (producto.isActivo()) {
                    producto.setEstadoProducto(EstadoProducto.CANCELADO);
                }
            }
        } else if (targetEstado == EstadoPedido.ENTREGADO || targetEstado == EstadoPedido.REALIZADO) {
            for (PedidoProducto producto : pedido.getProductos()) {
                if (producto.isActivo() && producto.getEstadoProducto() != EstadoProducto.CANCELADO) {
                    producto.setEstadoProducto(EstadoProducto.REALIZADO);
                }
            }
        } else if (targetEstado == EstadoPedido.PENDIENTE_IMPRESION) {
            List<PedidoProducto> vigentesParaPend = pedido.getProductos().stream()
                    .filter(p -> p.isActivo() && p.getEstadoProducto() != EstadoProducto.CANCELADO)
                    .toList();
            if (previousEstado == EstadoPedido.SOLICITADO
                    || (!vigentesParaPend.isEmpty() && vigentesParaPend.stream()
                    .allMatch(p -> p.getEstadoProducto() == EstadoProducto.SOLICITADO))) {
                for (PedidoProducto producto : vigentesParaPend) {
                    if (producto.getEstadoProducto() == EstadoProducto.SOLICITADO) {
                        producto.setEstadoProducto(EstadoProducto.PENDIENTE_IMPRESION);
                    }
                }
            } else if (previousEstado == EstadoPedido.REALIZADO
                    && !vigentesParaPend.isEmpty()
                    && vigentesParaPend.stream().allMatch(p -> p.getEstadoProducto() == EstadoProducto.REALIZADO)) {
                for (PedidoProducto producto : vigentesParaPend) {
                    producto.setEstadoProducto(EstadoProducto.PENDIENTE_IMPRESION);
                }
            }
        }

        if (targetEstado != EstadoPedido.CANCELADO) {
            List<PedidoProducto> vigentes = pedido.getProductos().stream()
                    .filter(p -> p.isActivo() && p.getEstadoProducto() != EstadoProducto.CANCELADO)
                    .toList();
            if (vigentes.isEmpty()) {
                throw new BadRequestException("Un pedido activo debe tener al menos un producto no cancelado");
            }
            if (targetEstado == EstadoPedido.SOLICITADO) {
                boolean hasInProductionItem = vigentes.stream().anyMatch(
                        p -> p.getEstadoProducto() == EstadoProducto.PENDIENTE_IMPRESION
                                || p.getEstadoProducto() == EstadoProducto.IMPRIMIENDO
                                || p.getEstadoProducto() == EstadoProducto.REALIZADO
                );
                if (hasInProductionItem) {
                    throw new BadRequestException(
                            "Un pedido en estado SOLICITADO no puede tener productos en produccion o realizados"
                    );
                }
            }
        }

        boolean preserveCanceledFinancials = !isCreate
                && targetEstado == EstadoPedido.CANCELADO
                && request.montoTotal() == null;
        BigDecimal montoTotal = preserveCanceledFinancials
                ? pedido.getMontoTotal()
                : resolveMontoTotal(request.montoTotal(), pedido.getProductos());
        BigDecimal montoSena;
        BigDecimal montoPagado;
        LocalDate fechaSenado;
        LocalDate fechaSaldado;
        MedioPago medioPago;
        InitialPaymentPlan initialPaymentPlan = null;

        if (isCreate) {
            montoSena = defaultZero(request.montoSena());
            if (request.montoPagado() != null && request.montoPagado().compareTo(montoSena) < 0) {
                throw new BadRequestException("El monto pagado no puede ser menor que la sena");
            }
            montoPagado = request.montoPagado() != null ? request.montoPagado() : montoSena;
            validateMontoWithinLimit(montoSena, "La sena");
            validateMontoWithinLimit(montoPagado, "El monto pagado");
            if (montoPagado.compareTo(BigDecimal.ZERO) > 0) {
                if (targetEstado == EstadoPedido.CANCELADO) {
                    throw new BadRequestException("No se puede crear un pedido cancelado con pagos iniciales");
                }
                if (request.medioPago() == null || request.medioPago() == MedioPago.MIXTO) {
                    throw new BadRequestException(
                            "Para registrar una sena o pago inicial debe indicar medioPago EFECTIVO o TRANSFERENCIA"
                    );
                }
                medioPago = request.medioPago();
                fechaSenado = montoSena.compareTo(BigDecimal.ZERO) > 0
                        ? (request.fechaSenado() != null ? request.fechaSenado() : BusinessTime.today())
                        : null;
                LocalDate fechaPagoInicial = fechaSenado != null ? fechaSenado : fechaSolicitado;
                fechaSaldado = (montoTotal != null && montoPagado.compareTo(montoTotal) >= 0)
                        ? fechaPagoInicial
                        : null;
                initialPaymentPlan = new InitialPaymentPlan(
                        montoSena, montoPagado, montoTotal, medioPago, fechaPagoInicial
                );
            } else {
                medioPago = null;
                fechaSenado = null;
                fechaSaldado = (targetEstado != EstadoPedido.CANCELADO
                        && montoTotal != null
                        && montoTotal.compareTo(BigDecimal.ZERO) == 0)
                        ? BusinessTime.today()
                        : null;
            }
        } else {
            // Campos financieros derivados son propiedad exclusiva de pagos_pedido / PagoService (RN-PE-06)
            montoSena = defaultZero(pedido.getMontoSena());
            montoPagado = defaultZero(pedido.getMontoPagado());
            fechaSenado = pedido.getFechaSenado();
            medioPago = pedido.getMedioPago();
            fechaSaldado = preserveCanceledFinancials
                    ? pedido.getFechaSaldado()
                    : resolveFechaSaldadoForUpdate(pedido, montoTotal, montoPagado);
        }

        LocalDate fechaBase = fechaSenado != null ? fechaSenado : fechaSolicitado;
        LocalDate fechaEstimada = request.fechaEstimada() != null
                ? request.fechaEstimada()
                : (isCreate ? null : pedido.getFechaEstimada());
        if (fechaEstimada == null && (targetEstado == EstadoPedido.PENDIENTE_IMPRESION || fechaSenado != null)) {
            fechaEstimada = fechaBase.plusDays(DEFAULT_ESTIMATED_DAYS);
        }

        boolean effectiveExcepcionSena = resolveExcepcionFlag(
                request.excepcionSena(), pedido.isExcepcionSena(), isCreate
        );
        boolean effectiveExcepcionPlazo = resolveExcepcionFlag(
                request.excepcionPlazo(), pedido.isExcepcionPlazo(), isCreate
        );
        boolean effectiveExcepcionEntrega = resolveExcepcionFlag(
                request.excepcionEntrega(), pedido.isExcepcionEntrega(), isCreate
        );
        String effectiveNotasExcepcion = resolveNotasExcepcion(
                request.notasExcepcion(), pedido.getNotasExcepcion(), isCreate
        );

        // Validaciones flexibles (HTTP 422 sin confirmacion explicita)
        if (targetEstado != EstadoPedido.CANCELADO) {
            if (targetEstado == EstadoPedido.PENDIENTE_IMPRESION || targetEstado == EstadoPedido.REALIZADO) {
                validateMinimumDeposit(montoTotal, montoPagado, effectiveExcepcionSena);
            }
            if (fechaEstimada != null
                    && (isCreate
                    || pedido.getFechaEstimada() == null
                    || !fechaEstimada.equals(pedido.getFechaEstimada())
                    || !fechaBase.equals(previousFechaBase)
                    || (previousExcepcionPlazo && !effectiveExcepcionPlazo))) {
                validateDeliveryWindow(fechaBase, fechaEstimada, effectiveExcepcionPlazo);
            }
            if (targetEstado == EstadoPedido.ENTREGADO) {
                validateDeliveryBalance(montoTotal, montoPagado, effectiveExcepcionEntrega);
                if (pedido.getFechaEntregado() == null) {
                    pedido.setFechaEntregado(BusinessTime.today());
                }
            }
        }

        pedido.setFechaSenado(fechaSenado);
        pedido.setFechaEstimada(fechaEstimada);
        pedido.setMontoSena(montoSena);
        pedido.setMontoPagado(montoPagado);
        pedido.setMontoTotal(montoTotal);
        pedido.setFechaSaldado(fechaSaldado);
        pedido.setMedioPago(medioPago);
        pedido.setEstado(targetEstado);
        pedido.setExcepcionSena(effectiveExcepcionSena);
        pedido.setExcepcionPlazo(effectiveExcepcionPlazo);
        pedido.setExcepcionEntrega(effectiveExcepcionEntrega);
        pedido.setNotasExcepcion(effectiveNotasExcepcion);
        pedido.setNotas(trimToNull(request.notas()));
        return initialPaymentPlan;
    }

    private LocalDate resolveFechaSaldadoForUpdate(Pedido pedido, BigDecimal montoTotal, BigDecimal montoPagado) {
        if (montoTotal == null || montoPagado.compareTo(montoTotal) < 0) {
            return null;
        }
        if (pedido.getFechaSaldado() != null) {
            return pedido.getFechaSaldado();
        }
        return pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(pedido.getId()).stream()
                .map(PagoPedido::getFechaPago)
                .max(LocalDate::compareTo)
                .orElse(BusinessTime.today());
    }

    private boolean resolveExcepcionFlag(Boolean requested, boolean current, boolean isCreate) {
        if (isCreate) {
            return Boolean.TRUE.equals(requested);
        }
        return requested != null ? requested : current;
    }

    private String resolveNotasExcepcion(String requested, String current, boolean isCreate) {
        if (isCreate) {
            return trimToNull(requested);
        }
        return requested != null ? trimToNull(requested) : current;
    }

    private void persistirPagosIniciales(Pedido pedido, InitialPaymentPlan plan) {
        if (plan.montoSena().compareTo(BigDecimal.ZERO) > 0) {
            pagoPedidoRepository.save(PagoPedido.builder()
                    .pedido(pedido)
                    .tipo(TipoPago.SENA)
                    .monto(plan.montoSena())
                    .medioPago(plan.medioPago())
                    .fechaPago(plan.fechaPagoInicial())
                    .observacion("Sena inicial registrada con el pedido")
                    .build());
            if (plan.montoPagado().compareTo(plan.montoSena()) > 0) {
                BigDecimal resto = plan.montoPagado().subtract(plan.montoSena());
                TipoPago tipoResto = (plan.montoTotal() != null && plan.montoPagado().compareTo(plan.montoTotal()) >= 0)
                        ? TipoPago.SALDO
                        : TipoPago.PARCIAL;
                pagoPedidoRepository.save(PagoPedido.builder()
                        .pedido(pedido)
                        .tipo(tipoResto)
                        .monto(resto)
                        .medioPago(plan.medioPago())
                        .fechaPago(plan.fechaPagoInicial())
                        .observacion("Pago inicial registrado con el pedido")
                        .build());
            }
            return;
        }

        TipoPago tipo = (plan.montoTotal() != null && plan.montoPagado().compareTo(plan.montoTotal()) >= 0)
                ? TipoPago.TOTAL
                : TipoPago.PARCIAL;
        pagoPedidoRepository.save(PagoPedido.builder()
                .pedido(pedido)
                .tipo(tipo)
                .monto(plan.montoPagado())
                .medioPago(plan.medioPago())
                .fechaPago(plan.fechaPagoInicial())
                .observacion("Pago inicial registrado con el pedido")
                .build());
    }

    private void syncProductos(Pedido pedido, List<PedidoProductoRequest> items, EstadoPedido targetEstado) {
        Map<Long, PedidoProducto> existingById = pedido.getProductos().stream()
                .filter(p -> p.getId() != null && p.isActivo())
                .collect(Collectors.toMap(PedidoProducto::getId, Function.identity()));

        Set<Long> retainedIds = new HashSet<>();
        EstadoProducto defaultItemStatus = switch (targetEstado) {
            case PENDIENTE_IMPRESION -> EstadoProducto.PENDIENTE_IMPRESION;
            case REALIZADO, ENTREGADO -> EstadoProducto.REALIZADO;
            case CANCELADO -> EstadoProducto.CANCELADO;
            default -> EstadoProducto.SOLICITADO;
        };

        for (PedidoProductoRequest itemReq : items) {
            if (itemReq.id() != null) {
                PedidoProducto existing = existingById.get(itemReq.id());
                if (existing == null) {
                    throw new ResourceNotFoundException(
                            "Producto de pedido no encontrado en este pedido con id: " + itemReq.id()
                    );
                }
                if (!retainedIds.add(existing.getId())) {
                    throw new BadRequestException("Producto duplicado en la solicitud con id: " + itemReq.id());
                }
                Modelo modelo = resolveModeloForExistingItem(existing, itemReq.modeloId());
                existing.setModelo(modelo);
                existing.setDescripcionProducto(itemReq.descripcionProducto().trim());
                existing.setCantidad(itemReq.cantidad());
                existing.setPrecioUnitario(itemReq.precioUnitario());
                existing.setRutaArchivoAjustado(trimToNull(itemReq.rutaArchivoAjustado()));
                if (itemReq.estadoProducto() != null) {
                    existing.setEstadoProducto(itemReq.estadoProducto());
                }
            } else {
                Modelo modelo = resolveModelo(itemReq.modeloId());
                PedidoProducto created = PedidoProducto.builder()
                        .modelo(modelo)
                        .descripcionProducto(itemReq.descripcionProducto().trim())
                        .cantidad(itemReq.cantidad())
                        .precioUnitario(itemReq.precioUnitario())
                        .rutaArchivoAjustado(trimToNull(itemReq.rutaArchivoAjustado()))
                        .estadoProducto(itemReq.estadoProducto() != null ? itemReq.estadoProducto() : defaultItemStatus)
                        .build();
                pedido.agregarProducto(created);
            }
        }

        for (PedidoProducto existing : existingById.values()) {
            if (!retainedIds.contains(existing.getId())) {
                existing.setEstadoProducto(EstadoProducto.CANCELADO);
                existing.markDeleted();
            }
        }
    }

    private BigDecimal resolveMontoTotal(BigDecimal explicitTotal, List<PedidoProducto> productos) {
        if (explicitTotal != null) {
            validateMontoWithinLimit(explicitTotal, "El monto total");
            return explicitTotal;
        }
        List<PedidoProducto> activeNonCanceled = productos.stream()
                .filter(p -> p.isActivo() && p.getEstadoProducto() != EstadoProducto.CANCELADO)
                .toList();
        if (activeNonCanceled.isEmpty()) {
            return null;
        }
        BigDecimal sum = BigDecimal.ZERO;
        for (PedidoProducto p : activeNonCanceled) {
            if (p.getPrecioUnitario() == null) {
                return null;
            }
            BigDecimal subtotal = p.getPrecioUnitario().multiply(BigDecimal.valueOf(p.getCantidad()));
            validateMontoWithinLimit(subtotal, "El subtotal de " + p.getDescripcionProducto());
            sum = sum.add(subtotal);
            validateMontoWithinLimit(sum, "El monto total");
        }
        return sum;
    }

    private void validateMontoWithinLimit(BigDecimal monto, String label) {
        if (monto != null && monto.compareTo(MAX_MONTO) > 0) {
            throw new BadRequestException(label + " supera el maximo permitido (9.999.999.999,99)");
        }
    }

    private void validateMinimumDeposit(BigDecimal montoTotal, BigDecimal montoPagado, boolean excepcionSena) {
        if (excepcionSena) {
            return;
        }
        if (montoTotal == null) {
            throw new BusinessRuleException(
                    "RN-PE-03",
                    "excepcionSena",
                    "El pedido no tiene monto total definido para validar el 50% de sena; confirme excepcionSena para continuar"
            );
        }
        BigDecimal required = montoTotal.multiply(SENA_MINIMA_RATIO);
        if (montoPagado.compareTo(required) < 0) {
            throw new BusinessRuleException(
                    "RN-PE-03",
                    "excepcionSena",
                    "La sena o monto pagado es menor al 50% sugerido del total; confirme excepcionSena para pasar a produccion"
            );
        }
    }

    private void validateDeliveryWindow(LocalDate fechaBase, LocalDate fechaEstimada, boolean excepcionPlazo) {
        if (excepcionPlazo) {
            return;
        }
        long days = ChronoUnit.DAYS.between(fechaBase, fechaEstimada);
        if (days < MIN_DELIVERY_DAYS || days > MAX_DELIVERY_DAYS) {
            throw new BusinessRuleException(
                    "RN-PE-04",
                    "excepcionPlazo",
                    "La fecha estimada queda fuera de la ventana habitual de 7 a 30 dias; confirme excepcionPlazo para continuar"
            );
        }
    }

    private void validateDeliveryBalance(BigDecimal montoTotal, BigDecimal montoPagado, boolean excepcionEntrega) {
        if (excepcionEntrega) {
            return;
        }
        if (montoTotal == null || montoPagado.compareTo(montoTotal) < 0) {
            throw new BusinessRuleException(
                    "RN-PE-05",
                    "excepcionEntrega",
                    "El pedido tiene saldo pendiente o monto sin definir; confirme excepcionEntrega para marcarlo como entregado"
            );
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
                validateMinimumDeposit(
                        pedido.getMontoTotal(),
                        defaultZero(pedido.getMontoPagado()),
                        pedido.isExcepcionSena()
                );
            }
            pedido.setEstado(EstadoPedido.REALIZADO);
        }
    }

    private void syncTrabajosForPedido(Pedido pedido) {
        List<TrabajoImpresion> todosActivos = pedido.getId() != null
                ? trabajoImpresionRepository.findAllByPedidoProductoPedidoIdAndActivoTrue(pedido.getId())
                : List.of();
        Map<Long, List<TrabajoImpresion>> activosPorProducto = (todosActivos != null ? todosActivos : List.<TrabajoImpresion>of())
                .stream()
                .filter(TrabajoImpresion::isActivo)
                .filter(t -> t.getPedidoProducto() != null && t.getPedidoProducto().getId() != null)
                .collect(Collectors.groupingBy(t -> t.getPedidoProducto().getId()));

        for (PedidoProducto producto : pedido.getProductos()) {
            List<TrabajoImpresion> activos = producto.getId() != null
                    ? activosPorProducto.getOrDefault(producto.getId(), List.of())
                    : List.of();

            if (!producto.isActivo()
                    || producto.getEstadoProducto() == EstadoProducto.CANCELADO
                    || pedido.getEstado() == EstadoPedido.CANCELADO) {
                softDeleteTrabajos(activos);
                continue;
            }

            switch (producto.getEstadoProducto()) {
                case SOLICITADO -> softDeleteTrabajos(activos);
                case PENDIENTE_IMPRESION -> syncItemTrabajosAsPendiente(producto, activos);
                case IMPRIMIENDO -> syncItemTrabajosAsImprimiendo(producto, activos);
                case REALIZADO -> syncItemTrabajosAsImpreso(activos);
            }
        }
    }

    private void softDeleteTrabajos(List<TrabajoImpresion> activos) {
        List<TrabajoImpresion> operables = filterOperableTrabajos(activos);
        if (!operables.isEmpty()) {
            operables.forEach(TrabajoImpresion::markDeleted);
            trabajoImpresionRepository.saveAll(operables);
        }
    }

    private List<TrabajoImpresion> filterOperableTrabajos(List<TrabajoImpresion> activos) {
        return activos.stream()
                .filter(t -> t.getEstado() != EstadoTrabajo.IMPRESO)
                .toList();
    }

    private void syncItemTrabajosAsPendiente(PedidoProducto producto, List<TrabajoImpresion> activos) {
        List<TrabajoImpresion> operables = filterOperableTrabajos(activos);
        if (operables.isEmpty()) {
            trabajoImpresionRepository.save(TrabajoImpresion.builder()
                    .pedidoProducto(producto)
                    .estado(EstadoTrabajo.PENDIENTE)
                    .build());
            return;
        }
        boolean changed = false;
        for (TrabajoImpresion t : operables) {
            if (t.getEstado() != EstadoTrabajo.PENDIENTE) {
                t.setEstado(EstadoTrabajo.PENDIENTE);
                t.setFechaFin(null);
                changed = true;
            }
        }
        if (changed) {
            trabajoImpresionRepository.saveAll(operables);
        }
    }

    private void syncItemTrabajosAsImprimiendo(PedidoProducto producto, List<TrabajoImpresion> activos) {
        Instant now = Instant.now();
        List<TrabajoImpresion> operables = filterOperableTrabajos(activos);
        if (operables.isEmpty()) {
            trabajoImpresionRepository.save(TrabajoImpresion.builder()
                    .pedidoProducto(producto)
                    .estado(EstadoTrabajo.IMPRIMIENDO)
                    .fechaInicio(now)
                    .build());
            return;
        }
        boolean changed = false;
        for (TrabajoImpresion t : operables) {
            if (t.getEstado() != EstadoTrabajo.IMPRIMIENDO) {
                t.setEstado(EstadoTrabajo.IMPRIMIENDO);
                if (t.getFechaInicio() == null) {
                    t.setFechaInicio(now);
                }
                t.setFechaFin(null);
                changed = true;
            }
        }
        if (changed) {
            trabajoImpresionRepository.saveAll(operables);
        }
    }

    private void syncItemTrabajosAsImpreso(List<TrabajoImpresion> activos) {
        List<TrabajoImpresion> operables = filterOperableTrabajos(activos);
        if (operables.isEmpty()) {
            return;
        }
        Instant now = Instant.now();
        boolean changed = false;
        for (TrabajoImpresion t : operables) {
            if (t.getEstado() != EstadoTrabajo.IMPRESO) {
                t.setEstado(EstadoTrabajo.IMPRESO);
                if (t.getFechaInicio() == null) {
                    t.setFechaInicio(now);
                }
                if (t.getFechaFin() == null) {
                    t.setFechaFin(now);
                }
                changed = true;
            }
        }
        if (changed) {
            trabajoImpresionRepository.saveAll(operables);
        }
    }

    private boolean matchesSearch(Pedido p, String q) {
        String normalized = SearchNormalizer.normalizeForSearch(q);
        if (normalized.isEmpty()) {
            return true;
        }
        if (String.valueOf(p.getNumeroPedido()).contains(normalized)) {
            return true;
        }
        Cliente c = p.getCliente();
        if (containsNormalized(c.getNombreCompleto(), normalized) || containsNormalized(c.getApodo(), normalized)) {
            return true;
        }
        return p.getProductos().stream()
                .filter(PedidoProducto::isActivo)
                .anyMatch(prod -> containsNormalized(prod.getDescripcionProducto(), normalized));
    }

    private boolean matchesQuickFilter(Pedido p, String filtro, LocalDate hoy) {
        if (filtro == null) {
            return true;
        }
        return switch (filtro.toUpperCase(Locale.ROOT)) {
            case "EN_CONSULTA" -> p.getEstado() == EstadoPedido.SOLICITADO;
            case "POR_IMPRIMIR" -> p.getEstado() == EstadoPedido.PENDIENTE_IMPRESION;
            case "SALDO_PENDIENTE" -> p.getEstado() != EstadoPedido.CANCELADO
                    && (p.getMontoTotal() == null || p.getMontoPagado().compareTo(p.getMontoTotal()) < 0);
            case "ENTREGAS_SEMANA" -> p.getEstado() != EstadoPedido.ENTREGADO
                    && p.getEstado() != EstadoPedido.CANCELADO
                    && p.getFechaEstimada() != null
                    && !p.getFechaEstimada().isBefore(hoy)
                    && !p.getFechaEstimada().isAfter(hoy.plusDays(7));
            case "ATRASADOS" -> p.getEstado() != EstadoPedido.ENTREGADO
                    && p.getEstado() != EstadoPedido.CANCELADO
                    && p.getFechaEstimada() != null
                    && p.getFechaEstimada().isBefore(hoy);
            default -> throw new BadRequestException("Filtro rapido no soportado: " + filtro);
        };
    }

    private Integer resolveNumeroPedidoForCreate(Integer requestedNumber) {
        if (requestedNumber == null) {
            int candidate = pedidoRepository.findMaxNumeroPedidoActivo() + 1;
            while (pedidoRepository.existsByNumeroPedido(candidate)) {
                candidate++;
            }
            return candidate;
        }
        if (pedidoRepository.existsByNumeroPedido(requestedNumber)) {
            throw new ConflictException("Ya existe un pedido con el numero: " + requestedNumber);
        }
        return requestedNumber;
    }

    private String mergeExceptionNotes(String existing, String extra) {
        String existingClean = trimToNull(existing);
        String extraClean = trimToNull(extra);
        if (extraClean == null) {
            return existingClean;
        }
        if (existingClean == null || existingClean.equalsIgnoreCase(extraClean)) {
            return extraClean;
        }
        String lowerExisting = existingClean.toLowerCase(Locale.ROOT);
        String lowerExtra = extraClean.toLowerCase(Locale.ROOT);
        if (lowerExtra.startsWith(lowerExisting + " · ")) {
            return extraClean;
        }
        if (lowerExisting.contains(lowerExtra)) {
            return existingClean;
        }
        return existingClean + " · " + extraClean;
    }

    private Pedido findActivePedido(Long id) {
        return pedidoRepository.findByIdAndActivoTrue(id)
                .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado con id: " + id));
    }

    private Pedido findActivePedidoForUpdate(Long id) {
        return pedidoRepository.findByIdAndActivoTrueForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado con id: " + id));
    }

    private Cliente findActiveCliente(Long clienteId) {
        return clienteRepository.findByIdAndActivoTrue(clienteId)
                .orElseThrow(() -> new ResourceNotFoundException("Cliente activo no encontrado con id: " + clienteId));
    }

    private Modelo resolveModeloForExistingItem(PedidoProducto existing, Long requestedModeloId) {
        if (requestedModeloId != null
                && existing.getModelo() != null
                && existing.getModelo().getId().equals(requestedModeloId)) {
            return existing.getModelo();
        }
        return resolveModelo(requestedModeloId);
    }

    private Modelo resolveModelo(Long modeloId) {
        if (modeloId == null) {
            return null;
        }
        return modeloRepository.findByIdAndActivoTrue(modeloId)
                .orElseThrow(() -> new ResourceNotFoundException("Modelo activo no encontrado con id: " + modeloId));
    }

    private PedidoResumenResponse toResumenResponse(Pedido p) {
        int activeCount = (int) p.getProductos().stream().filter(PedidoProducto::isActivo).count();
        return new PedidoResumenResponse(
                p.getId(),
                p.getNumeroPedido(),
                p.getCliente().getId(),
                formatClienteDisplay(p.getCliente()),
                p.getFechaSolicitado(),
                p.getFechaEstimada(),
                p.getMontoSena(),
                p.getMontoPagado(),
                p.getMontoTotal(),
                computeSaldoPendiente(p.getMontoTotal(), p.getMontoPagado()),
                p.getMedioPago(),
                p.getEstado(),
                p.isExcepcionSena() || p.isExcepcionPlazo() || p.isExcepcionEntrega(),
                activeCount
        );
    }

    private PedidoResumenResponse toEliminadoResumenResponse(Pedido p) {
        int totalCount = p.getProductos().size();
        return new PedidoResumenResponse(
                p.getId(),
                null,
                p.getCliente().getId(),
                formatClienteDisplay(p.getCliente()),
                p.getFechaSolicitado(),
                p.getFechaEstimada(),
                p.getMontoSena(),
                p.getMontoPagado(),
                p.getMontoTotal(),
                computeSaldoPendiente(p.getMontoTotal(), p.getMontoPagado()),
                p.getMedioPago(),
                p.getEstado(),
                p.isExcepcionSena() || p.isExcepcionPlazo() || p.isExcepcionEntrega(),
                totalCount
        );
    }

    private PedidoResponse toDetailResponse(Pedido p) {
        List<PedidoProductoResponse> items = p.getProductos().stream()
                .filter(PedidoProducto::isActivo)
                .map(this::toProductoResponse)
                .toList();

        return new PedidoResponse(
                p.getId(),
                p.getNumeroPedido(),
                p.getCliente().getId(),
                formatClienteDisplay(p.getCliente()),
                p.getFechaSolicitado(),
                p.getFechaSenado(),
                p.getFechaEstimada(),
                p.getFechaSaldado(),
                p.getFechaEntregado(),
                p.getMontoSena(),
                p.getMontoPagado(),
                p.getMontoTotal(),
                computeSaldoPendiente(p.getMontoTotal(), p.getMontoPagado()),
                p.getMedioPago(),
                p.getEstado(),
                p.isExcepcionSena(),
                p.isExcepcionPlazo(),
                p.isExcepcionEntrega(),
                p.getNotasExcepcion(),
                p.getNotas(),
                items,
                p.getCreatedAt(),
                p.getUpdatedAt(),
                p.getCliente().isActivo(),
                p.getDeletedAt()
        );
    }

    private PedidoResponse toEliminadoDetailResponse(Pedido p) {
        List<PedidoProductoResponse> items = p.getProductos().stream()
                .map(item -> {
                    BigDecimal subtotal = item.getPrecioUnitario() != null
                            ? item.getPrecioUnitario().multiply(BigDecimal.valueOf(item.getCantidad()))
                            : null;
                    boolean modeloActivo = item.getModelo() != null && item.getModelo().isActivo();
                    return new PedidoProductoResponse(
                            item.getId(),
                            modeloActivo ? item.getModelo().getId() : null,
                            modeloActivo ? item.getModelo().getNombre() : null,
                            item.getDescripcionProducto(),
                            item.getCantidad(),
                            item.getPrecioUnitario(),
                            subtotal,
                            item.getRutaArchivoAjustado(),
                            item.getEstadoProducto()
                    );
                })
                .toList();

        return new PedidoResponse(
                p.getId(),
                null,
                p.getCliente().getId(),
                formatClienteDisplay(p.getCliente()),
                p.getFechaSolicitado(),
                p.getFechaSenado(),
                p.getFechaEstimada(),
                p.getFechaSaldado(),
                p.getFechaEntregado(),
                p.getMontoSena(),
                p.getMontoPagado(),
                p.getMontoTotal(),
                computeSaldoPendiente(p.getMontoTotal(), p.getMontoPagado()),
                p.getMedioPago(),
                p.getEstado(),
                p.isExcepcionSena(),
                p.isExcepcionPlazo(),
                p.isExcepcionEntrega(),
                p.getNotasExcepcion(),
                p.getNotas(),
                items,
                p.getCreatedAt(),
                p.getUpdatedAt(),
                p.getCliente().isActivo(),
                p.getDeletedAt()
        );
    }

    private PedidoProductoResponse toProductoResponse(PedidoProducto item) {
        BigDecimal subtotal = item.getPrecioUnitario() != null
                ? item.getPrecioUnitario().multiply(BigDecimal.valueOf(item.getCantidad()))
                : null;
        return new PedidoProductoResponse(
                item.getId(),
                item.getModelo() != null ? item.getModelo().getId() : null,
                item.getModelo() != null ? item.getModelo().getNombre() : null,
                item.getDescripcionProducto(),
                item.getCantidad(),
                item.getPrecioUnitario(),
                subtotal,
                item.getRutaArchivoAjustado(),
                item.getEstadoProducto()
        );
    }

    private BigDecimal computeSaldoPendiente(BigDecimal montoTotal, BigDecimal montoPagado) {
        if (montoTotal == null) {
            return null;
        }
        BigDecimal diff = montoTotal.subtract(defaultZero(montoPagado));
        return diff.compareTo(BigDecimal.ZERO) > 0 ? diff : BigDecimal.ZERO;
    }

    private String formatClienteDisplay(Cliente cliente) {
        if (cliente.getNombreCompleto() != null && !cliente.getNombreCompleto().isBlank()) {
            return cliente.getNombreCompleto();
        }
        return cliente.getApodo();
    }

    private BigDecimal defaultZero(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }

    private boolean containsNormalized(String text, String normalizedTerm) {
        return text != null && SearchNormalizer.normalizeForSearch(text).contains(normalizedTerm);
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private record InitialPaymentPlan(
            BigDecimal montoSena,
            BigDecimal montoPagado,
            BigDecimal montoTotal,
            MedioPago medioPago,
            LocalDate fechaPagoInicial
    ) {
    }
}
