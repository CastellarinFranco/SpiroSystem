package com.spirosystem.services;

import com.spirosystem.dto.ActualizarEstadoProductoRequest;
import com.spirosystem.dto.EntregarPedidoRequest;
import com.spirosystem.dto.PedidoProductoRequest;
import com.spirosystem.dto.PedidoProductoResponse;
import com.spirosystem.dto.PedidoRequest;
import com.spirosystem.dto.PedidoResponse;
import com.spirosystem.dto.PedidoResumenResponse;
import com.spirosystem.entities.Cliente;
import com.spirosystem.entities.Modelo;
import com.spirosystem.entities.Pedido;
import com.spirosystem.entities.PedidoProducto;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.EstadoProducto;
import com.spirosystem.exceptions.BadRequestException;
import com.spirosystem.exceptions.BusinessRuleException;
import com.spirosystem.exceptions.ConflictException;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.repository.ClienteRepository;
import com.spirosystem.repository.ModeloRepository;
import com.spirosystem.repository.PedidoProductoRepository;
import com.spirosystem.repository.PedidoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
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
    private static final long DEFAULT_ESTIMATED_DAYS = 14L;
    private static final long MIN_DELIVERY_DAYS = 7L;
    private static final long MAX_DELIVERY_DAYS = 30L;

    private final PedidoRepository pedidoRepository;
    private final PedidoProductoRepository pedidoProductoRepository;
    private final ClienteRepository clienteRepository;
    private final ModeloRepository modeloRepository;

    public List<PedidoResumenResponse> listar(EstadoPedido estado, Long clienteId, String q, String filtro) {
        String normalizedQuery = trimToNull(q);
        String normalizedFiltro = trimToNull(filtro);
        LocalDate hoy = LocalDate.now();

        return pedidoRepository.findAllActivosOrderByFechaAndNumero().stream()
                .filter(p -> estado == null || p.getEstado() == estado)
                .filter(p -> clienteId == null || p.getCliente().getId().equals(clienteId))
                .filter(p -> matchesSearch(p, normalizedQuery))
                .filter(p -> matchesQuickFilter(p, normalizedFiltro, hoy))
                .map(this::toResumenResponse)
                .toList();
    }

    public PedidoResponse obtenerPorId(Long id) {
        return toDetailResponse(findActivePedido(id));
    }

    @Transactional
    public PedidoResponse crear(PedidoRequest request) {
        Cliente cliente = findActiveCliente(request.clienteId());
        Integer numeroPedido = resolveNumeroPedidoForCreate(request.numeroPedido());

        Pedido pedido = Pedido.builder()
                .numeroPedido(numeroPedido)
                .cliente(cliente)
                .build();

        applyRequestToPedido(pedido, request, true);
        return toDetailResponse(pedidoRepository.save(pedido));
    }

    @Transactional
    public PedidoResponse actualizar(Long id, PedidoRequest request) {
        Pedido pedido = findActivePedido(id);
        Cliente cliente = findActiveCliente(request.clienteId());

        if (request.numeroPedido() != null && !request.numeroPedido().equals(pedido.getNumeroPedido())) {
            if (pedidoRepository.existsByNumeroPedidoAndIdNot(request.numeroPedido(), id)) {
                throw new ConflictException("Ya existe un pedido con el numero: " + request.numeroPedido());
            }
            pedido.setNumeroPedido(request.numeroPedido());
        }
        pedido.setCliente(cliente);

        applyRequestToPedido(pedido, request, false);
        return toDetailResponse(pedidoRepository.save(pedido));
    }

    @Transactional
    public PedidoResponse actualizarEstadoProducto(
            Long pedidoId,
            Long productoId,
            ActualizarEstadoProductoRequest request
    ) {
        Pedido pedido = findActivePedido(pedidoId);
        if (pedido.getEstado() == EstadoPedido.CANCELADO || pedido.getEstado() == EstadoPedido.ENTREGADO) {
            throw new BadRequestException("No se puede cambiar el estado de productos en un pedido " + pedido.getEstado());
        }

        PedidoProducto producto = pedidoProductoRepository.findByIdAndPedidoIdAndActivoTrue(productoId, pedidoId)
                .orElseThrow(() -> new ResourceNotFoundException("Producto de pedido no encontrado con id: " + productoId));

        producto.setEstadoProducto(request.estadoProducto());
        maybePromoteOrderToRealizado(pedido);

        return toDetailResponse(pedidoRepository.save(pedido));
    }

    @Transactional
    public PedidoResponse entregar(Long id, EntregarPedidoRequest request) {
        Pedido pedido = findActivePedido(id);
        if (pedido.getEstado() == EstadoPedido.CANCELADO) {
            throw new BadRequestException("No se puede entregar un pedido cancelado");
        }

        boolean excepcionEntrega = request != null && request.excepcionEntrega();
        boolean efectivoExcepcion = excepcionEntrega || pedido.isExcepcionEntrega();
        validateDeliveryBalance(pedido.getMontoTotal(), pedido.getMontoPagado(), efectivoExcepcion);

        pedido.setEstado(EstadoPedido.ENTREGADO);
        pedido.setExcepcionEntrega(efectivoExcepcion);
        LocalDate fechaEntregado = request != null && request.fechaEntregado() != null
                ? request.fechaEntregado()
                : LocalDate.now();
        pedido.setFechaEntregado(fechaEntregado);
        if (request != null && trimToNull(request.notasExcepcion()) != null) {
            pedido.setNotasExcepcion(trimToNull(request.notasExcepcion()));
        }

        return toDetailResponse(pedidoRepository.save(pedido));
    }

    @Transactional
    public PedidoResponse cancelar(Long id) {
        Pedido pedido = findActivePedido(id);
        if (pedido.getEstado() == EstadoPedido.ENTREGADO) {
            throw new BadRequestException("No se puede cancelar un pedido ya entregado");
        }

        pedido.setEstado(EstadoPedido.CANCELADO);
        for (PedidoProducto producto : pedido.getProductos()) {
            if (producto.isActivo()) {
                producto.setEstadoProducto(EstadoProducto.CANCELADO);
            }
        }
        return toDetailResponse(pedidoRepository.save(pedido));
    }

    @Transactional
    public void eliminar(Long id) {
        Pedido pedido = findActivePedido(id);
        pedido.setEstado(EstadoPedido.CANCELADO);
        pedido.markDeleted();
        for (PedidoProducto producto : pedido.getProductos()) {
            if (producto.isActivo()) {
                producto.setEstadoProducto(EstadoProducto.CANCELADO);
                producto.markDeleted();
            }
        }
        pedidoRepository.save(pedido);
    }

    private void applyRequestToPedido(Pedido pedido, PedidoRequest request, boolean isCreate) {
        EstadoPedido targetEstado = request.estado() != null
                ? request.estado()
                : (isCreate ? EstadoPedido.SOLICITADO : pedido.getEstado());

        LocalDate fechaSolicitado = request.fechaSolicitado() != null
                ? request.fechaSolicitado()
                : (pedido.getFechaSolicitado() != null ? pedido.getFechaSolicitado() : LocalDate.now());
        pedido.setFechaSolicitado(fechaSolicitado);

        syncProductos(pedido, request.productos(), targetEstado);

        BigDecimal montoTotal = resolveMontoTotal(request.montoTotal(), pedido.getProductos());
        BigDecimal montoSena = request.montoSena() != null ? request.montoSena() : defaultZero(pedido.getMontoSena());
        BigDecimal montoPagado = request.montoPagado() != null ? request.montoPagado() : defaultZero(pedido.getMontoPagado());
        if (montoPagado.compareTo(montoSena) < 0) {
            montoPagado = montoSena;
        }

        LocalDate fechaSenado = request.fechaSenado() != null
                ? request.fechaSenado()
                : (montoSena.compareTo(BigDecimal.ZERO) > 0 && pedido.getFechaSenado() == null ? LocalDate.now() : pedido.getFechaSenado());

        LocalDate fechaBase = fechaSenado != null ? fechaSenado : fechaSolicitado;
        LocalDate fechaEstimada = request.fechaEstimada();
        if (fechaEstimada == null && (targetEstado == EstadoPedido.PENDIENTE_IMPRESION || fechaSenado != null)) {
            fechaEstimada = fechaBase.plusDays(DEFAULT_ESTIMATED_DAYS);
        }

        // Validaciones flexibles (HTTP 422 sin confirmacion explicita)
        if (targetEstado == EstadoPedido.PENDIENTE_IMPRESION || targetEstado == EstadoPedido.REALIZADO) {
            validateMinimumDeposit(montoTotal, montoPagado, request.excepcionSena());
        }
        if (fechaEstimada != null) {
            validateDeliveryWindow(fechaBase, fechaEstimada, request.excepcionPlazo());
        }
        if (targetEstado == EstadoPedido.ENTREGADO) {
            validateDeliveryBalance(montoTotal, montoPagado, request.excepcionEntrega());
            if (pedido.getFechaEntregado() == null) {
                pedido.setFechaEntregado(LocalDate.now());
            }
        }

        pedido.setFechaSenado(fechaSenado);
        pedido.setFechaEstimada(fechaEstimada);
        pedido.setMontoSena(montoSena);
        pedido.setMontoPagado(montoPagado);
        pedido.setMontoTotal(montoTotal);
        if (montoTotal != null && montoPagado.compareTo(montoTotal) >= 0 && pedido.getFechaSaldado() == null) {
            pedido.setFechaSaldado(LocalDate.now());
        }
        pedido.setMedioPago(request.medioPago());
        pedido.setEstado(targetEstado);
        pedido.setExcepcionSena(request.excepcionSena());
        pedido.setExcepcionPlazo(request.excepcionPlazo());
        pedido.setExcepcionEntrega(request.excepcionEntrega());
        pedido.setNotasExcepcion(trimToNull(request.notasExcepcion()));
        pedido.setNotas(trimToNull(request.notas()));
    }

    private void syncProductos(Pedido pedido, List<PedidoProductoRequest> items, EstadoPedido targetEstado) {
        Map<Long, PedidoProducto> existingById = pedido.getProductos().stream()
                .filter(p -> p.getId() != null && p.isActivo())
                .collect(Collectors.toMap(PedidoProducto::getId, Function.identity()));

        Set<Long> retainedIds = new HashSet<>();
        EstadoProducto defaultItemStatus = targetEstado == EstadoPedido.PENDIENTE_IMPRESION
                ? EstadoProducto.PENDIENTE_IMPRESION
                : EstadoProducto.SOLICITADO;

        for (PedidoProductoRequest itemReq : items) {
            Modelo modelo = resolveModelo(itemReq.modeloId());
            if (itemReq.id() != null && existingById.containsKey(itemReq.id())) {
                PedidoProducto existing = existingById.get(itemReq.id());
                retainedIds.add(existing.getId());
                existing.setModelo(modelo);
                existing.setDescripcionProducto(itemReq.descripcionProducto().trim());
                existing.setCantidad(itemReq.cantidad());
                existing.setPrecioUnitario(itemReq.precioUnitario());
                existing.setRutaArchivoAjustado(trimToNull(itemReq.rutaArchivoAjustado()));
                if (itemReq.estadoProducto() != null) {
                    existing.setEstadoProducto(itemReq.estadoProducto());
                }
            } else {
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
            sum = sum.add(p.getPrecioUnitario().multiply(BigDecimal.valueOf(p.getCantidad())));
        }
        return sum;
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
            pedido.setEstado(EstadoPedido.REALIZADO);
        }
    }

    private boolean matchesSearch(Pedido p, String q) {
        if (q == null) {
            return true;
        }
        String lower = q.toLowerCase(Locale.ROOT);
        if (String.valueOf(p.getNumeroPedido()).contains(lower)) {
            return true;
        }
        Cliente c = p.getCliente();
        if (containsIgnoreCase(c.getNombreCompleto(), lower) || containsIgnoreCase(c.getApodo(), lower)) {
            return true;
        }
        return p.getProductos().stream()
                .filter(PedidoProducto::isActivo)
                .anyMatch(prod -> containsIgnoreCase(prod.getDescripcionProducto(), lower));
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
            return pedidoRepository.findMaxNumeroPedido() + 1;
        }
        if (pedidoRepository.existsByNumeroPedido(requestedNumber)) {
            throw new ConflictException("Ya existe un pedido con el numero: " + requestedNumber);
        }
        return requestedNumber;
    }

    private Pedido findActivePedido(Long id) {
        return pedidoRepository.findByIdAndActivoTrue(id)
                .orElseThrow(() -> new ResourceNotFoundException("Pedido no encontrado con id: " + id));
    }

    private Cliente findActiveCliente(Long clienteId) {
        return clienteRepository.findByIdAndActivoTrue(clienteId)
                .orElseThrow(() -> new ResourceNotFoundException("Cliente activo no encontrado con id: " + clienteId));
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
                p.getUpdatedAt()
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

    private boolean containsIgnoreCase(String text, String lowerTerm) {
        return text != null && text.toLowerCase(Locale.ROOT).contains(lowerTerm);
    }

    private String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
