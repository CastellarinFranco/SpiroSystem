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
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TrabajoImpresionServiceTest {

    @Mock
    private TrabajoImpresionRepository trabajoImpresionRepository;

    @Mock
    private PedidoProductoRepository pedidoProductoRepository;

    @Mock
    private PedidoRepository pedidoRepository;

    @Mock
    private ModeloRepository modeloRepository;

    @InjectMocks
    private TrabajoImpresionService trabajoImpresionService;

    private Pedido buildPedido(EstadoPedido estadoPedido, EstadoProducto estadoProducto) {
        Cliente cliente = Cliente.builder().id(1L).apodo("Frida").build();
        Modelo modelo = Modelo.builder().id(2L).nombre("Dragon Articulado").build();
        Pedido pedido = Pedido.builder()
                .id(10L)
                .numeroPedido(71)
                .cliente(cliente)
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("5000.00"))
                .estado(estadoPedido)
                .build();
        PedidoProducto prod = PedidoProducto.builder()
                .id(100L)
                .modelo(modelo)
                .descripcionProducto("Dragon dorado")
                .cantidad(1)
                .estadoProducto(estadoProducto)
                .build();
        pedido.agregarProducto(prod);
        return pedido;
    }

    @Test
    void crearDefaultsToPendienteAndSetsFechaInicioAndItemStatusWhenImprimiendo() {
        Pedido pedido = buildPedido(EstadoPedido.PENDIENTE_IMPRESION, EstadoProducto.SOLICITADO);
        PedidoProducto prod = pedido.getProductos().get(0);
        when(pedidoProductoRepository.findByIdAndActivoTrueAndPedidoActivoTrue(100L)).thenReturn(Optional.of(prod));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(pedido));
        when(trabajoImpresionRepository.save(any(TrabajoImpresion.class))).thenAnswer(inv -> {
            TrabajoImpresion t = inv.getArgument(0);
            t.setId(500L);
            return t;
        });

        TrabajoImpresionResponse pendiente = trabajoImpresionService.crear(new TrabajoImpresionRequest(
                100L, null, null, null, null, null, null, null, null, null
        ));
        assertThat(pendiente.id()).isEqualTo(500L);
        assertThat(pendiente.estado()).isEqualTo(EstadoTrabajo.PENDIENTE);
        assertThat(pendiente.fechaInicio()).isNull();
        assertThat(prod.getEstadoProducto()).isEqualTo(EstadoProducto.PENDIENTE_IMPRESION);

        TrabajoImpresionResponse imprimiendo = trabajoImpresionService.crear(new TrabajoImpresionRequest(
                100L, EstadoTrabajo.IMPRIMIENDO, "  PLA+ Negro  ", new BigDecimal("85.00"),
                new BigDecimal("3.50"), null, "  Cama 60C  ", null, null, null
        ));
        assertThat(imprimiendo.estado()).isEqualTo(EstadoTrabajo.IMPRIMIENDO);
        assertThat(imprimiendo.tipoFilamento()).isEqualTo("PLA+ Negro");
        assertThat(imprimiendo.notasTecnicas()).isEqualTo("Cama 60C");
        assertThat(imprimiendo.fechaInicio()).isNotNull();
        assertThat(prod.getEstadoProducto()).isEqualTo(EstadoProducto.IMPRIMIENDO);
    }

    @Test
    void crearRejectsMissingItemAndCanceledOrDeliveredOrders() {
        when(pedidoProductoRepository.findByIdAndActivoTrueAndPedidoActivoTrue(999L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> trabajoImpresionService.crear(new TrabajoImpresionRequest(
                999L, EstadoTrabajo.PENDIENTE, null, null, null, null, null, null, null, null
        ))).isInstanceOf(ResourceNotFoundException.class);

        Pedido cancelado = buildPedido(EstadoPedido.CANCELADO, EstadoProducto.CANCELADO);
        when(pedidoProductoRepository.findByIdAndActivoTrueAndPedidoActivoTrue(100L))
                .thenReturn(Optional.of(cancelado.getProductos().get(0)));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(cancelado));
        assertThatThrownBy(() -> trabajoImpresionService.crear(new TrabajoImpresionRequest(
                100L, EstadoTrabajo.PENDIENTE, null, null, null, null, null, null, null, null
        ))).isInstanceOf(BadRequestException.class);

        Pedido entregado = buildPedido(EstadoPedido.ENTREGADO, EstadoProducto.REALIZADO);
        when(pedidoProductoRepository.findByIdAndActivoTrueAndPedidoActivoTrue(100L))
                .thenReturn(Optional.of(entregado.getProductos().get(0)));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(entregado));
        assertThatThrownBy(() -> trabajoImpresionService.crear(new TrabajoImpresionRequest(
                100L, EstadoTrabajo.PENDIENTE, null, null, null, null, null, null, null, null
        ))).isInstanceOf(BadRequestException.class);
    }

    @Test
    void actualizarImpresoPromotesOrderAndEnforcesRnPe03WhenSolicitado() {
        Pedido enProduccion = buildPedido(EstadoPedido.PENDIENTE_IMPRESION, EstadoProducto.IMPRIMIENDO);
        PedidoProducto prod = enProduccion.getProductos().get(0);
        TrabajoImpresion trabajo = TrabajoImpresion.builder()
                .id(501L)
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.IMPRIMIENDO)
                .fechaInicio(Instant.parse("2026-12-10T10:00:00Z"))
                .build();

        when(trabajoImpresionRepository.findByIdActivaConContexto(501L)).thenReturn(Optional.of(trabajo));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(enProduccion));
        when(trabajoImpresionRepository.save(any(TrabajoImpresion.class))).thenAnswer(inv -> inv.getArgument(0));

        TrabajoImpresionResponse done = trabajoImpresionService.actualizar(501L, new ActualizarTrabajoImpresionRequest(
                EstadoTrabajo.IMPRESO, null, null, null,
                ResultadoBitacora.BIEN, "Salió impecable", null, null, null
        ));
        assertThat(done.estado()).isEqualTo(EstadoTrabajo.IMPRESO);
        assertThat(done.fechaFin()).isNotNull();
        assertThat(prod.getEstadoProducto()).isEqualTo(EstadoProducto.REALIZADO);
        assertThat(enProduccion.getEstado()).isEqualTo(EstadoPedido.REALIZADO);

        // Pedido en SOLICITADO bloquea transiciones de estado en trabajos (debe pasar a produccion primero)
        Pedido sinSena = buildPedido(EstadoPedido.SOLICITADO, EstadoProducto.IMPRIMIENDO);
        sinSena.setMontoPagado(BigDecimal.ZERO);
        sinSena.setExcepcionSena(false);
        TrabajoImpresion trabajoSolicitado = TrabajoImpresion.builder()
                .id(502L)
                .pedidoProducto(sinSena.getProductos().get(0))
                .estado(EstadoTrabajo.IMPRIMIENDO)
                .build();
        when(trabajoImpresionRepository.findByIdActivaConContexto(502L)).thenReturn(Optional.of(trabajoSolicitado));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(sinSena));

        assertThatThrownBy(() -> trabajoImpresionService.actualizar(502L, new ActualizarTrabajoImpresionRequest(
                EstadoTrabajo.IMPRESO, null, null, null, ResultadoBitacora.BIEN, null, null, null, null
        )))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void actualizarBackToPendientePreservesNotesAndRevertsProduct() {
        Pedido pedido = buildPedido(EstadoPedido.PENDIENTE_IMPRESION, EstadoProducto.IMPRIMIENDO);
        PedidoProducto prod = pedido.getProductos().get(0);
        TrabajoImpresion trabajo = TrabajoImpresion.builder()
                .id(503L)
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.IMPRIMIENDO)
                .fechaInicio(Instant.parse("2026-12-10T10:00:00Z"))
                .fechaFin(Instant.parse("2026-12-10T12:00:00Z"))
                .build();

        when(trabajoImpresionRepository.findByIdActivaConContexto(503L)).thenReturn(Optional.of(trabajo));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(pedido));
        when(trabajoImpresionRepository.findAllByPedidoProductoIdAndActivoTrue(100L)).thenReturn(List.of(trabajo));
        when(trabajoImpresionRepository.save(any(TrabajoImpresion.class))).thenAnswer(inv -> inv.getArgument(0));

        TrabajoImpresionResponse reverted = trabajoImpresionService.actualizar(503L, new ActualizarTrabajoImpresionRequest(
                EstadoTrabajo.PENDIENTE,
                null,
                null,
                null,
                null,
                "Subir temperatura de cama a 65C",
                null,
                null,
                null
        ));

        assertThat(reverted.estado()).isEqualTo(EstadoTrabajo.PENDIENTE);
        assertThat(reverted.fechaFin()).isNull();
        assertThat(reverted.resultadoBitacora()).isNull();
        assertThat(reverted.notasTecnicas()).isEqualTo("Subir temperatura de cama a 65C");
        assertThat(prod.getEstadoProducto()).isEqualTo(EstadoProducto.PENDIENTE_IMPRESION);
    }

    @Test
    void eliminarPerformsLogicalDeleteRevertsProductAndBitacoraValidatesModelo() {
        Pedido pedido = buildPedido(EstadoPedido.PENDIENTE_IMPRESION, EstadoProducto.IMPRIMIENDO);
        PedidoProducto prod = pedido.getProductos().get(0);
        TrabajoImpresion trabajo = TrabajoImpresion.builder()
                .id(504L)
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.IMPRIMIENDO)
                .build();

        when(trabajoImpresionRepository.findByIdActivaConContexto(504L)).thenReturn(Optional.of(trabajo));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(pedido));
        when(trabajoImpresionRepository.findAllByPedidoProductoIdAndActivoTrue(100L)).thenReturn(List.of(trabajo));

        trabajoImpresionService.eliminar(504L);

        assertThat(trabajo.isActivo()).isFalse();
        assertThat(trabajo.getDeletedAt()).isNotNull();
        assertThat(prod.getEstadoProducto()).isEqualTo(EstadoProducto.PENDIENTE_IMPRESION);
        verify(trabajoImpresionRepository).save(trabajo);
        verify(trabajoImpresionRepository, never()).delete(any());
        verify(trabajoImpresionRepository, never()).deleteById(any());

        // Bitacora de modelo existente (incluso dado de baja logica) vs inexistente
        Modelo modelo = prod.getModelo();
        when(modeloRepository.findById(2L)).thenReturn(Optional.of(modelo));
        when(trabajoImpresionRepository.findBitacoraPorModelo(2L, ResultadoBitacora.BIEN))
                .thenReturn(List.of(trabajo));

        List<BitacoraModeloEntryResponse> bitacora = trabajoImpresionService
                .listarBitacoraPorModelo(2L, ResultadoBitacora.BIEN);
        assertThat(bitacora).hasSize(1);
        assertThat(bitacora.get(0).trabajoId()).isEqualTo(504L);
        assertThat(bitacora.get(0).numeroPedido()).isEqualTo(71);

        when(modeloRepository.findById(999L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> trabajoImpresionService.listarBitacoraPorModelo(999L, null))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void actualizarOnEntregadoOrderAllowsTechnicalFieldsButBlocksStateChange() {
        Pedido entregado = buildPedido(EstadoPedido.ENTREGADO, EstadoProducto.REALIZADO);
        PedidoProducto prod = entregado.getProductos().get(0);
        TrabajoImpresion trabajo = TrabajoImpresion.builder()
                .id(505L)
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.IMPRESO)
                .build();

        when(trabajoImpresionRepository.findByIdActivaConContexto(505L)).thenReturn(Optional.of(trabajo));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(entregado));

        // Intentar cambiar estado en pedido entregado falla
        assertThatThrownBy(() -> trabajoImpresionService.actualizar(505L, new ActualizarTrabajoImpresionRequest(
                EstadoTrabajo.PENDIENTE, null, null, null, null, null, null, null, null
        ))).isInstanceOf(BadRequestException.class);

        // Editar solo campos tecnicos manteniendo IMPRESO funciona
        when(trabajoImpresionRepository.save(any(TrabajoImpresion.class))).thenAnswer(inv -> inv.getArgument(0));
        TrabajoImpresionResponse updated = trabajoImpresionService.actualizar(505L, new ActualizarTrabajoImpresionRequest(
                EstadoTrabajo.IMPRESO, "PLA Blanco", new BigDecimal("45.00"), new BigDecimal("2.00"),
                ResultadoBitacora.BIEN, "Nota post-entrega", null, null, null
        ));

        assertThat(updated.estado()).isEqualTo(EstadoTrabajo.IMPRESO);
        assertThat(updated.tipoFilamento()).isEqualTo("PLA Blanco");
        assertThat(updated.notasTecnicas()).isEqualTo("Nota post-entrega");
        assertThat(entregado.getEstado()).isEqualTo(EstadoPedido.ENTREGADO);
    }

    @Test
    void actualizarToPendienteOrImprimiendoDegradesRealizadoOrderAndClearsFieldsExplicitly() {
        Pedido realizado = buildPedido(EstadoPedido.REALIZADO, EstadoProducto.REALIZADO);
        PedidoProducto prod = realizado.getProductos().get(0);
        TrabajoImpresion trabajo = TrabajoImpresion.builder()
                .id(506L)
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.IMPRESO)
                .tipoFilamento("PETG")
                .cantidadFilamentoG(new BigDecimal("120.00"))
                .horasImpresion(new BigDecimal("4.50"))
                .resultadoBitacora(ResultadoBitacora.BIEN)
                .notasTecnicas("Con soporte")
                .urlFotoResultado("https://example.com/foto.png")
                .build();

        when(trabajoImpresionRepository.findByIdActivaConContexto(506L)).thenReturn(Optional.of(trabajo));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(realizado));
        when(trabajoImpresionRepository.save(any(TrabajoImpresion.class))).thenAnswer(inv -> inv.getArgument(0));

        TrabajoImpresionResponse reverted = trabajoImpresionService.actualizar(506L, new ActualizarTrabajoImpresionRequest(
                EstadoTrabajo.IMPRIMIENDO,
                "",
                null,
                null,
                null,
                "   ",
                "",
                null,
                null,
                true,
                true,
                true
        ));

        assertThat(realizado.getEstado()).isEqualTo(EstadoPedido.PENDIENTE_IMPRESION);
        assertThat(prod.getEstadoProducto()).isEqualTo(EstadoProducto.IMPRIMIENDO);
        assertThat(reverted.tipoFilamento()).isNull();
        assertThat(reverted.cantidadFilamentoG()).isNull();
        assertThat(reverted.horasImpresion()).isNull();
        assertThat(reverted.resultadoBitacora()).isNull();
        assertThat(reverted.notasTecnicas()).isNull();
        assertThat(reverted.urlFotoResultado()).isNull();
    }

    @Test
    void updatingNotesOnImpresoPreservesFechaFinAndDeletingImpresoRevertsRealizadoProductAndOrder() {
        Instant originalFin = Instant.parse("2026-12-10T16:30:00Z");
        Pedido realizado = buildPedido(EstadoPedido.REALIZADO, EstadoProducto.REALIZADO);
        PedidoProducto prod = realizado.getProductos().get(0);
        TrabajoImpresion trabajo = TrabajoImpresion.builder()
                .id(507L)
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.IMPRESO)
                .fechaInicio(Instant.parse("2026-12-10T12:00:00Z"))
                .fechaFin(originalFin)
                .build();

        when(trabajoImpresionRepository.findByIdActivaConContexto(507L)).thenReturn(Optional.of(trabajo));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(realizado));
        when(trabajoImpresionRepository.save(any(TrabajoImpresion.class))).thenAnswer(inv -> inv.getArgument(0));

        TrabajoImpresionResponse editedNotes = trabajoImpresionService.actualizar(507L, new ActualizarTrabajoImpresionRequest(
                EstadoTrabajo.IMPRESO, "PLA+", null, null, ResultadoBitacora.BIEN, "Nota posterior", null, null, null
        ));
        assertThat(editedNotes.fechaFin()).isEqualTo(originalFin);

        // Eliminar el unico trabajo IMPRESO de un producto REALIZADO revierte producto y pedido a PENDIENTE_IMPRESION
        when(trabajoImpresionRepository.findAllByPedidoProductoIdAndActivoTrue(100L)).thenReturn(List.of(trabajo));

        trabajoImpresionService.eliminar(507L);
        assertThat(trabajo.isActivo()).isFalse();
        assertThat(prod.getEstadoProducto()).isEqualTo(EstadoProducto.PENDIENTE_IMPRESION);
        assertThat(realizado.getEstado()).isEqualTo(EstadoPedido.PENDIENTE_IMPRESION);
    }

    @Test
    void editingNotesOnSiblingPendingJobDoesNotDowngradeRealizadoAndDeletingImpresoRespectsImprimiendoSibling() {
        Pedido realizado = buildPedido(EstadoPedido.REALIZADO, EstadoProducto.REALIZADO);
        PedidoProducto prod = realizado.getProductos().get(0);
        TrabajoImpresion pendienteViejo = TrabajoImpresion.builder()
                .id(601L)
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.PENDIENTE)
                .build();
        TrabajoImpresion impresoOk = TrabajoImpresion.builder()
                .id(602L)
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.IMPRESO)
                .fechaFin(Instant.parse("2026-12-10T16:00:00Z"))
                .build();

        when(trabajoImpresionRepository.findByIdActivaConContexto(601L)).thenReturn(Optional.of(pendienteViejo));
        when(trabajoImpresionRepository.save(any(TrabajoImpresion.class))).thenAnswer(inv -> inv.getArgument(0));

        TrabajoImpresionResponse edited = trabajoImpresionService.actualizar(601L, new ActualizarTrabajoImpresionRequest(
                null, "PLA+", null, null, null, "Nota tecnica", null, null, null
        ));
        assertThat(edited.estado()).isEqualTo(EstadoTrabajo.PENDIENTE);
        assertThat(prod.getEstadoProducto()).isEqualTo(EstadoProducto.REALIZADO);
        assertThat(realizado.getEstado()).isEqualTo(EstadoPedido.REALIZADO);

        TrabajoImpresion imprimiendo = TrabajoImpresion.builder()
                .id(603L)
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.IMPRIMIENDO)
                .build();
        when(trabajoImpresionRepository.findByIdActivaConContexto(602L)).thenReturn(Optional.of(impresoOk));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(realizado));
        when(trabajoImpresionRepository.findAllByPedidoProductoIdAndActivoTrue(100L))
                .thenReturn(List.of(impresoOk, imprimiendo));

        trabajoImpresionService.eliminar(602L);
        assertThat(impresoOk.isActivo()).isFalse();
        assertThat(prod.getEstadoProducto()).isEqualTo(EstadoProducto.IMPRIMIENDO);
        assertThat(realizado.getEstado()).isEqualTo(EstadoPedido.PENDIENTE_IMPRESION);
    }

    @Test
    void crearBlocksJobOnSolicitadoOrder() {
        Pedido solicitado = buildPedido(EstadoPedido.SOLICITADO, EstadoProducto.SOLICITADO);
        when(pedidoProductoRepository.findByIdAndActivoTrueAndPedidoActivoTrue(100L))
                .thenReturn(Optional.of(solicitado.getProductos().get(0)));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(solicitado));

        assertThatThrownBy(() -> trabajoImpresionService.crear(new TrabajoImpresionRequest(
                100L, EstadoTrabajo.IMPRIMIENDO, null, null, null, null, null, null, null, null
        )))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void actualizarRejectsFechaFinBeforeFechaInicioOnTransitionAndTechnicalEdit() {
        Pedido pedido = buildPedido(EstadoPedido.PENDIENTE_IMPRESION, EstadoProducto.IMPRIMIENDO);
        PedidoProducto prod = pedido.getProductos().get(0);
        Instant start = Instant.parse("2026-12-10T15:00:00Z");
        Instant beforeStart = Instant.parse("2026-12-10T14:59:59Z");
        TrabajoImpresion trabajo = TrabajoImpresion.builder()
                .id(700L)
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.IMPRIMIENDO)
                .fechaInicio(start)
                .build();

        when(trabajoImpresionRepository.findByIdActivaConContexto(700L)).thenReturn(Optional.of(trabajo));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(pedido));

        assertThatThrownBy(() -> trabajoImpresionService.actualizar(700L, new ActualizarTrabajoImpresionRequest(
                EstadoTrabajo.IMPRESO, null, null, null, null, null, null, start, beforeStart
        )))
                .isInstanceOf(BadRequestException.class);

        assertThatThrownBy(() -> trabajoImpresionService.actualizar(700L, new ActualizarTrabajoImpresionRequest(
                null, "PLA", null, null, null, "nota", null, start, beforeStart
        )))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void actualizarAcceptsFechaFinEqualOrAfterFechaInicio() {
        Pedido pedido = buildPedido(EstadoPedido.PENDIENTE_IMPRESION, EstadoProducto.IMPRIMIENDO);
        PedidoProducto prod = pedido.getProductos().get(0);
        Instant start = Instant.parse("2026-12-10T15:00:00Z");
        Instant after = Instant.parse("2026-12-10T17:00:00Z");
        TrabajoImpresion trabajo = TrabajoImpresion.builder()
                .id(701L)
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.IMPRIMIENDO)
                .fechaInicio(start)
                .build();

        when(trabajoImpresionRepository.findByIdActivaConContexto(701L)).thenReturn(Optional.of(trabajo));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(pedido));
        when(trabajoImpresionRepository.findAllByPedidoProductoIdAndActivoTrue(100L)).thenReturn(List.of(trabajo));
        when(trabajoImpresionRepository.save(any(TrabajoImpresion.class))).thenAnswer(inv -> inv.getArgument(0));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));

        TrabajoImpresionResponse same = trabajoImpresionService.actualizar(701L, new ActualizarTrabajoImpresionRequest(
                null, null, null, null, null, null, null, start, start
        ));
        assertThat(same.fechaFin()).isEqualTo(start);

        TrabajoImpresionResponse done = trabajoImpresionService.actualizar(701L, new ActualizarTrabajoImpresionRequest(
                EstadoTrabajo.IMPRESO, null, null, null, null, null, null, start, after
        ));
        assertThat(done.fechaFin()).isEqualTo(after);
    }

    @Test
    void reprintWorkflowKeepsItemAndOrderInProgressDespiteHistoricalImpresoJobAndLocksPedido() {
        Pedido pedido = buildPedido(EstadoPedido.PENDIENTE_IMPRESION, EstadoProducto.PENDIENTE_IMPRESION);
        PedidoProducto prod = pedido.getProductos().get(0);
        TrabajoImpresion historicoImpreso = TrabajoImpresion.builder()
                .id(800L)
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.IMPRESO)
                .fechaFin(Instant.parse("2026-12-09T14:00:00Z"))
                .build();
        TrabajoImpresion reimpresion = TrabajoImpresion.builder()
                .id(801L)
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.PENDIENTE)
                .build();

        when(trabajoImpresionRepository.findByIdActivaConContexto(801L)).thenReturn(Optional.of(reimpresion));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(pedido));
        when(trabajoImpresionRepository.findAllByPedidoProductoIdAndActivoTrue(100L))
                .thenReturn(List.of(historicoImpreso, reimpresion));
        when(trabajoImpresionRepository.save(any(TrabajoImpresion.class))).thenAnswer(inv -> inv.getArgument(0));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));

        // Starting reprint keeps item IMPRIMIENDO and order PENDIENTE_IMPRESION (not REALIZADO)
        trabajoImpresionService.actualizar(801L, new ActualizarTrabajoImpresionRequest(
                EstadoTrabajo.IMPRIMIENDO, null, null, null, null, null, null, null, null
        ));
        assertThat(prod.getEstadoProducto()).isEqualTo(EstadoProducto.IMPRIMIENDO);
        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.PENDIENTE_IMPRESION);
        verify(pedidoRepository).findByIdAndActivoTrueForUpdate(10L);

        // Reverting reprint to PENDIENTE keeps item PENDIENTE_IMPRESION
        trabajoImpresionService.actualizar(801L, new ActualizarTrabajoImpresionRequest(
                EstadoTrabajo.PENDIENTE, null, null, null, null, null, null, null, null
        ));
        assertThat(prod.getEstadoProducto()).isEqualTo(EstadoProducto.PENDIENTE_IMPRESION);
        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.PENDIENTE_IMPRESION);

        // Completing reprint promotes item & order to REALIZADO
        trabajoImpresionService.actualizar(801L, new ActualizarTrabajoImpresionRequest(
                EstadoTrabajo.IMPRESO, null, null, null, null, null, null, null, null
        ));
        assertThat(prod.getEstadoProducto()).isEqualTo(EstadoProducto.REALIZADO);
        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.REALIZADO);
    }

    @Test
    void actualizarBlocksStateChangeOnSolicitadoAndEliminarSkipsSyncOnSolicitadoOrCanceledItem() {
        Pedido solicitado = buildPedido(EstadoPedido.SOLICITADO, EstadoProducto.SOLICITADO);
        PedidoProducto prodSol = solicitado.getProductos().get(0);
        TrabajoImpresion jobSol = TrabajoImpresion.builder()
                .id(810L)
                .pedidoProducto(prodSol)
                .estado(EstadoTrabajo.IMPRESO)
                .build();

        when(trabajoImpresionRepository.findByIdActivaConContexto(810L)).thenReturn(Optional.of(jobSol));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(solicitado));

        assertThatThrownBy(() -> trabajoImpresionService.actualizar(810L, new ActualizarTrabajoImpresionRequest(
                EstadoTrabajo.IMPRIMIENDO, null, null, null, null, null, null, null, null
        ))).isInstanceOf(BadRequestException.class);

        trabajoImpresionService.eliminar(810L);
        assertThat(jobSol.isActivo()).isFalse();
        assertThat(prodSol.getEstadoProducto()).isEqualTo(EstadoProducto.SOLICITADO);
        assertThat(solicitado.getEstado()).isEqualTo(EstadoPedido.SOLICITADO);

        // Deleting historical job on a CANCELED sibling item must not downgrade REALIZADO order
        Pedido realizado = buildPedido(EstadoPedido.REALIZADO, EstadoProducto.REALIZADO);
        PedidoProducto itemCancelado = PedidoProducto.builder()
                .id(102L)
                .descripcionProducto("Cancelado")
                .cantidad(1)
                .estadoProducto(EstadoProducto.CANCELADO)
                .build();
        realizado.agregarProducto(itemCancelado);
        TrabajoImpresion jobCancelado = TrabajoImpresion.builder()
                .id(811L)
                .pedidoProducto(itemCancelado)
                .estado(EstadoTrabajo.IMPRESO)
                .build();

        when(trabajoImpresionRepository.findByIdActivaConContexto(811L)).thenReturn(Optional.of(jobCancelado));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(realizado));

        trabajoImpresionService.eliminar(811L);
        assertThat(jobCancelado.isActivo()).isFalse();
        assertThat(itemCancelado.getEstadoProducto()).isEqualTo(EstadoProducto.CANCELADO);
        assertThat(realizado.getEstado()).isEqualTo(EstadoPedido.REALIZADO);
    }
}
