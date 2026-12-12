package com.spirosystem.services;

import com.spirosystem.dto.ActualizarEstadoProductoRequest;
import com.spirosystem.dto.EntregarPedidoRequest;
import com.spirosystem.dto.PedidoProductoRequest;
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
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PedidoServiceTest {

    @Mock
    private PedidoRepository pedidoRepository;

    @Mock
    private PedidoProductoRepository pedidoProductoRepository;

    @Mock
    private ClienteRepository clienteRepository;

    @Mock
    private ModeloRepository modeloRepository;

    @Mock
    private PagoPedidoRepository pagoPedidoRepository;

    @Mock
    private TrabajoImpresionRepository trabajoImpresionRepository;

    @InjectMocks
    private PedidoService pedidoService;

    @Test
    void crearAllowsQuotePendingWithoutPricesAndAutoAssignsNumeroPedido() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Frida").build();
        when(clienteRepository.findByIdAndActivoTrue(1L)).thenReturn(Optional.of(cliente));
        when(pedidoRepository.findMaxNumeroPedido()).thenReturn(70);
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> {
            Pedido p = inv.getArgument(0);
            p.setId(100L);
            return p;
        });

        PedidoRequest request = new PedidoRequest(
                null, 1L, LocalDate.of(2026, 12, 10), null, null,
                null, null, null, null, EstadoPedido.SOLICITADO,
                false, false, false, null, "Presupuesto inicial",
                List.of(new PedidoProductoRequest(null, null, "Dragon grande", 1, null, null, null))
        );

        PedidoResponse response = pedidoService.crear(request);

        assertThat(response.id()).isEqualTo(100L);
        assertThat(response.numeroPedido()).isEqualTo(71);
        assertThat(response.estado()).isEqualTo(EstadoPedido.SOLICITADO);
        assertThat(response.montoTotal()).isNull();
        assertThat(response.saldoPendiente()).isNull();
        assertThat(response.productos()).hasSize(1);
    }

    @Test
    void crearRejectsDuplicateNumeroPedidoWithConflict() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Frida").build();
        when(clienteRepository.findByIdAndActivoTrue(1L)).thenReturn(Optional.of(cliente));
        when(pedidoRepository.existsByNumeroPedido(71)).thenReturn(true);

        PedidoRequest request = new PedidoRequest(
                71, 1L, null, null, null, null, null, null, null, EstadoPedido.SOLICITADO,
                false, false, false, null, null,
                List.of(new PedidoProductoRequest(null, null, "Llavero", 1, null, null, null))
        );

        assertThatThrownBy(() -> pedidoService.crear(request))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void crearCalculatesDefaultTotalAndPlus14DaysWhenEnteringProductionWithValidDeposit() {
        Cliente cliente = Cliente.builder().id(1L).nombreCompleto("Ana Gomez").build();
        Modelo modelo = Modelo.builder().id(2L).nombre("Maceta Groot").build();
        when(clienteRepository.findByIdAndActivoTrue(1L)).thenReturn(Optional.of(cliente));
        when(modeloRepository.findByIdAndActivoTrue(2L)).thenReturn(Optional.of(modelo));
        when(pedidoRepository.findMaxNumeroPedido()).thenReturn(71);
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> {
            Pedido p = inv.getArgument(0);
            p.setId(101L);
            return p;
        });

        LocalDate fechaSena = LocalDate.of(2026, 12, 10);
        PedidoRequest request = new PedidoRequest(
                null, 1L, fechaSena, fechaSena, null,
                new BigDecimal("10000.00"), null, null,
                MedioPago.TRANSFERENCIA, EstadoPedido.PENDIENTE_IMPRESION,
                false, false, false, null, null,
                List.of(new PedidoProductoRequest(null, 2L, "Maceta Groot x2", 2, new BigDecimal("10000.00"), null, null))
        );

        PedidoResponse response = pedidoService.crear(request);

        assertThat(response.montoTotal()).isEqualByComparingTo("20000.00");
        assertThat(response.montoPagado()).isEqualByComparingTo("10000.00");
        assertThat(response.saldoPendiente()).isEqualByComparingTo("10000.00");
        assertThat(response.fechaEstimada()).isEqualTo(LocalDate.of(2026, 12, 24));
    }

    @Test
    void crearEnforces50PercentDepositAnd7To30DayWindowWithExplicitExceptions() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Familiar").build();
        when(clienteRepository.findByIdAndActivoTrue(1L)).thenReturn(Optional.of(cliente));
        when(pedidoRepository.findMaxNumeroPedido()).thenReturn(72);

        LocalDate base = LocalDate.of(2026, 12, 10);

        // Seña < 50% sin excepcion -> 422 RN-PE-03
        PedidoRequest sinExcepcionSena = new PedidoRequest(
                null, 1L, base, base, base.plusDays(14),
                new BigDecimal("2000.00"), null, new BigDecimal("10000.00"),
                MedioPago.EFECTIVO, EstadoPedido.PENDIENTE_IMPRESION,
                false, false, false, null, null,
                List.of(new PedidoProductoRequest(null, null, "Figura", 1, new BigDecimal("10000.00"), null, null))
        );
        assertThatThrownBy(() -> pedidoService.crear(sinExcepcionSena))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> {
                    BusinessRuleException bre = (BusinessRuleException) ex;
                    assertThat(bre.getRuleCode()).isEqualTo("RN-PE-03");
                    assertThat(bre.getConfirmationField()).isEqualTo("excepcionSena");
                });

        // Plazo < 7 dias sin excepcion -> 422 RN-PE-04
        PedidoRequest sinExcepcionPlazo = new PedidoRequest(
                null, 1L, base, base, base.plusDays(3),
                new BigDecimal("6000.00"), null, new BigDecimal("10000.00"),
                MedioPago.EFECTIVO, EstadoPedido.PENDIENTE_IMPRESION,
                false, false, false, null, null,
                List.of(new PedidoProductoRequest(null, null, "Urgente", 1, new BigDecimal("10000.00"), null, null))
        );
        assertThatThrownBy(() -> pedidoService.crear(sinExcepcionPlazo))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> {
                    BusinessRuleException bre = (BusinessRuleException) ex;
                    assertThat(bre.getRuleCode()).isEqualTo("RN-PE-04");
                    assertThat(bre.getConfirmationField()).isEqualTo("excepcionPlazo");
                });

        // Con ambas excepciones confirmadas -> OK
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> {
            Pedido p = inv.getArgument(0);
            p.setId(102L);
            return p;
        });
        PedidoRequest conAmbasExcepciones = new PedidoRequest(
                null, 1L, base, base, base.plusDays(3),
                new BigDecimal("2000.00"), null, new BigDecimal("10000.00"),
                MedioPago.EFECTIVO, EstadoPedido.PENDIENTE_IMPRESION,
                true, true, false, "Es mi primo y lo necesita urgente", null,
                List.of(new PedidoProductoRequest(null, null, "Urgente", 1, new BigDecimal("10000.00"), null, null))
        );

        PedidoResponse ok = pedidoService.crear(conAmbasExcepciones);
        assertThat(ok.excepcionSena()).isTrue();
        assertThat(ok.excepcionPlazo()).isTrue();
        assertThat(ok.notasExcepcion()).isEqualTo("Es mi primo y lo necesita urgente");
    }

    @Test
    void entregarEnforcesPaidInFullUnlessExcepcionEntregaAndBlocksCanceledOrder() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Juan").build();
        Pedido conSaldo = Pedido.builder()
                .id(20L)
                .numeroPedido(75)
                .cliente(cliente)
                .montoTotal(new BigDecimal("12000.00"))
                .montoPagado(new BigDecimal("6000.00"))
                .estado(EstadoPedido.REALIZADO)
                .build();
        when(pedidoRepository.findByIdAndActivoTrue(20L)).thenReturn(Optional.of(conSaldo));

        assertThatThrownBy(() -> pedidoService.entregar(20L, new EntregarPedidoRequest(null, false, null)))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> {
                    BusinessRuleException bre = (BusinessRuleException) ex;
                    assertThat(bre.getRuleCode()).isEqualTo("RN-PE-05");
                    assertThat(bre.getConfirmationField()).isEqualTo("excepcionEntrega");
                });

        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));
        PedidoResponse entregadoConExcepcion = pedidoService.entregar(
                20L,
                new EntregarPedidoRequest(LocalDate.of(2026, 12, 15), true, "Paga la semana que viene")
        );
        assertThat(entregadoConExcepcion.estado()).isEqualTo(EstadoPedido.ENTREGADO);
        assertThat(entregadoConExcepcion.fechaEntregado()).isEqualTo(LocalDate.of(2026, 12, 15));
        assertThat(entregadoConExcepcion.excepcionEntrega()).isTrue();

        Pedido cancelado = Pedido.builder()
                .id(21L)
                .numeroPedido(76)
                .cliente(cliente)
                .estado(EstadoPedido.CANCELADO)
                .build();
        when(pedidoRepository.findByIdAndActivoTrue(21L)).thenReturn(Optional.of(cancelado));

        assertThatThrownBy(() -> pedidoService.entregar(21L, new EntregarPedidoRequest(null, true, null)))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void actualizarEstadoProductoAutoPromotesOrderToRealizadoWhenAllActiveItemsDone() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Mica").build();
        Pedido pedido = Pedido.builder()
                .id(30L)
                .numeroPedido(80)
                .cliente(cliente)
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build();
        PedidoProducto prod1 = PedidoProducto.builder()
                .id(301L)
                .descripcionProducto("Item 1")
                .cantidad(1)
                .estadoProducto(EstadoProducto.REALIZADO)
                .build();
        PedidoProducto prod2 = PedidoProducto.builder()
                .id(302L)
                .descripcionProducto("Item 2")
                .cantidad(1)
                .estadoProducto(EstadoProducto.IMPRIMIENDO)
                .build();
        pedido.agregarProducto(prod1);
        pedido.agregarProducto(prod2);

        when(pedidoRepository.findByIdAndActivoTrue(30L)).thenReturn(Optional.of(pedido));
        when(pedidoProductoRepository.findByIdAndPedidoIdAndActivoTrue(302L, 30L)).thenReturn(Optional.of(prod2));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));

        PedidoResponse response = pedidoService.actualizarEstadoProducto(
                30L, 302L, new ActualizarEstadoProductoRequest(EstadoProducto.REALIZADO)
        );

        assertThat(prod2.getEstadoProducto()).isEqualTo(EstadoProducto.REALIZADO);
        assertThat(response.estado()).isEqualTo(EstadoPedido.REALIZADO);
    }

    @Test
    void cancelarAndEliminarPreserveHistoryWithoutPhysicalDeleteAndQuickFiltersWork() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Leo").build();
        LocalDate hoy = LocalDate.now();
        Pedido pedido = Pedido.builder()
                .id(40L)
                .numeroPedido(90)
                .cliente(cliente)
                .fechaSolicitado(hoy.minusDays(15))
                .fechaEstimada(hoy.minusDays(1))
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("5000.00"))
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build();
        PedidoProducto prod = PedidoProducto.builder()
                .id(401L)
                .descripcionProducto("Mate")
                .cantidad(1)
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION)
                .build();
        pedido.agregarProducto(prod);

        when(pedidoRepository.findAllActivosOrderByFechaAndNumero()).thenReturn(List.of(pedido));
        List<PedidoResumenResponse> atrasados = pedidoService.listar(null, null, null, "ATRASADOS");
        List<PedidoResumenResponse> saldoPendiente = pedidoService.listar(null, null, null, "SALDO_PENDIENTE");
        assertThat(atrasados).hasSize(1);
        assertThat(saldoPendiente).hasSize(1);
        assertThat(saldoPendiente.get(0).saldoPendiente()).isEqualByComparingTo("5000.00");

        when(pedidoRepository.findByIdAndActivoTrue(40L)).thenReturn(Optional.of(pedido));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));

        PedidoResponse cancelado = pedidoService.cancelar(40L);
        assertThat(cancelado.estado()).isEqualTo(EstadoPedido.CANCELADO);
        assertThat(prod.getEstadoProducto()).isEqualTo(EstadoProducto.CANCELADO);
        assertThat(pedido.isActivo()).isTrue();

        pedidoService.eliminar(40L);
        assertThat(pedido.isActivo()).isFalse();
        assertThat(pedido.getDeletedAt()).isNotNull();
        assertThat(prod.isActivo()).isFalse();
        assertThat(prod.getDeletedAt()).isNotNull();
        verify(pedidoRepository, never()).delete(any());
        verify(pedidoRepository, never()).deleteById(any());
    }

    @Test
    void crearPersistsInitialPagoPedidoRowsAndRejectsMissingOrMixtoMedioPago() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Frida").build();
        when(clienteRepository.findByIdAndActivoTrue(1L)).thenReturn(Optional.of(cliente));
        when(pedidoRepository.findMaxNumeroPedido()).thenReturn(70);

        LocalDate base = LocalDate.of(2026, 12, 10);

        // Falta medioPago cuando montoSena > 0 -> 400
        PedidoRequest sinMedio = new PedidoRequest(
                null, 1L, base, base, null,
                new BigDecimal("5000.00"), null, new BigDecimal("10000.00"),
                null, EstadoPedido.PENDIENTE_IMPRESION,
                null, null, null, null, null,
                List.of(new PedidoProductoRequest(null, null, "Maceta", 1, new BigDecimal("10000.00"), null, null))
        );
        assertThatThrownBy(() -> pedidoService.crear(sinMedio))
                .isInstanceOf(BadRequestException.class);

        // Medio MIXTO en alta inicial -> 400
        PedidoRequest conMixto = new PedidoRequest(
                null, 1L, base, base, null,
                new BigDecimal("5000.00"), null, new BigDecimal("10000.00"),
                MedioPago.MIXTO, EstadoPedido.PENDIENTE_IMPRESION,
                null, null, null, null, null,
                List.of(new PedidoProductoRequest(null, null, "Maceta", 1, new BigDecimal("10000.00"), null, null))
        );
        assertThatThrownBy(() -> pedidoService.crear(conMixto))
                .isInstanceOf(BadRequestException.class);

        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> {
            Pedido p = inv.getArgument(0);
            p.setId(201L);
            return p;
        });

        // Sena + saldo restante en un mismo alta -> 2 filas en pagos_pedido (SENA + SALDO)
        PedidoRequest senaYSaldo = new PedidoRequest(
                null, 1L, base, base, null,
                new BigDecimal("5000.00"), new BigDecimal("10000.00"), new BigDecimal("10000.00"),
                MedioPago.TRANSFERENCIA, EstadoPedido.PENDIENTE_IMPRESION,
                null, null, null, null, null,
                List.of(new PedidoProductoRequest(null, null, "Maceta", 1, new BigDecimal("10000.00"), null, null))
        );

        PedidoResponse created = pedidoService.crear(senaYSaldo);
        assertThat(created.fechaSaldado()).isEqualTo(base);

        ArgumentCaptor<PagoPedido> captor = ArgumentCaptor.forClass(PagoPedido.class);
        verify(pagoPedidoRepository, times(2)).save(captor.capture());
        List<PagoPedido> savedPagos = captor.getAllValues();
        assertThat(savedPagos.get(0).getTipo()).isEqualTo(TipoPago.SENA);
        assertThat(savedPagos.get(0).getMonto()).isEqualByComparingTo("5000.00");
        assertThat(savedPagos.get(0).getMedioPago()).isEqualTo(MedioPago.TRANSFERENCIA);
        assertThat(savedPagos.get(0).getFechaPago()).isEqualTo(base);
        assertThat(savedPagos.get(1).getTipo()).isEqualTo(TipoPago.SALDO);
        assertThat(savedPagos.get(1).getMonto()).isEqualByComparingTo("5000.00");
    }

    @Test
    void actualizarRejectsTerminalOrdersPreservesDerivedFinancialsAndValidatesItems() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Sofia").build();
        PedidoRequest dummyReq = new PedidoRequest(
                null, 1L, null, null, null, null, null, null, null, EstadoPedido.SOLICITADO,
                null, null, null, null, null,
                List.of(new PedidoProductoRequest(null, null, "Item", 1, null, null, null))
        );

        Pedido cancelado = Pedido.builder().id(50L).numeroPedido(50).cliente(cliente).estado(EstadoPedido.CANCELADO).build();
        when(pedidoRepository.findByIdAndActivoTrue(50L)).thenReturn(Optional.of(cancelado));
        assertThatThrownBy(() -> pedidoService.actualizar(50L, dummyReq))
                .isInstanceOf(BadRequestException.class);

        Pedido entregado = Pedido.builder().id(51L).numeroPedido(51).cliente(cliente).estado(EstadoPedido.ENTREGADO).build();
        when(pedidoRepository.findByIdAndActivoTrue(51L)).thenReturn(Optional.of(entregado));
        assertThatThrownBy(() -> pedidoService.actualizar(51L, dummyReq))
                .isInstanceOf(BadRequestException.class);

        // Pedido en produccion con pagos previos, fechaEstimada manual y excepcionSena previa
        LocalDate fechaSena = LocalDate.of(2026, 12, 1);
        LocalDate fechaEstimadaManual = LocalDate.of(2026, 12, 10);
        Pedido enCurso = Pedido.builder()
                .id(52L)
                .numeroPedido(52)
                .cliente(cliente)
                .fechaSolicitado(LocalDate.of(2026, 12, 1))
                .fechaSenado(fechaSena)
                .fechaEstimada(fechaEstimadaManual)
                .fechaSaldado(LocalDate.of(2026, 12, 2))
                .montoSena(new BigDecimal("4000.00"))
                .montoPagado(new BigDecimal("10000.00"))
                .montoTotal(new BigDecimal("10000.00"))
                .medioPago(MedioPago.MIXTO)
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .excepcionSena(true)
                .excepcionPlazo(false)
                .excepcionEntrega(false)
                .notasExcepcion("Familiar")
                .build();
        PedidoProducto itemExistente = PedidoProducto.builder()
                .id(521L)
                .descripcionProducto("Figura A")
                .cantidad(1)
                .precioUnitario(new BigDecimal("10000.00"))
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION)
                .build();
        enCurso.agregarProducto(itemExistente);

        when(pedidoRepository.findByIdAndActivoTrue(52L)).thenReturn(Optional.of(enCurso));
        when(clienteRepository.findByIdAndActivoTrue(1L)).thenReturn(Optional.of(cliente));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));

        // PUT omite fechaEstimada, medioPago, montoSena, montoPagado y flags excepcion*, pero sube total a 15000
        PedidoRequest editReq = new PedidoRequest(
                null, 1L, null, null, null,
                new BigDecimal("999.00"), new BigDecimal("999.00"), null,
                null, null,
                null, null, null, null, "Actualizado",
                List.of(
                        new PedidoProductoRequest(521L, null, "Figura A", 1, new BigDecimal("10000.00"), null, null),
                        new PedidoProductoRequest(null, null, "Figura B", 1, new BigDecimal("5000.00"), null, null)
                )
        );

        PedidoResponse updated = pedidoService.actualizar(52L, editReq);
        assertThat(updated.montoTotal()).isEqualByComparingTo("15000.00");
        assertThat(updated.montoSena()).isEqualByComparingTo("4000.00");
        assertThat(updated.montoPagado()).isEqualByComparingTo("10000.00");
        assertThat(updated.medioPago()).isEqualTo(MedioPago.MIXTO);
        assertThat(updated.fechaEstimada()).isEqualTo(fechaEstimadaManual);
        assertThat(updated.fechaSaldado()).isNull();
        assertThat(updated.excepcionSena()).isTrue();
        assertThat(updated.notasExcepcion()).isEqualTo("Familiar");

        // Producto ajeno/inexistente -> 404
        PedidoRequest idAjeno = new PedidoRequest(
                null, 1L, null, null, null, null, null, null, null, null,
                null, null, null, null, null,
                List.of(new PedidoProductoRequest(999L, null, "Ajeno", 1, new BigDecimal("5000.00"), null, null))
        );
        assertThatThrownBy(() -> pedidoService.actualizar(52L, idAjeno))
                .isInstanceOf(ResourceNotFoundException.class);

        // Producto duplicado en request -> 400
        PedidoRequest idDuplicado = new PedidoRequest(
                null, 1L, null, null, null, null, null, null, null, null,
                null, null, null, null, null,
                List.of(
                        new PedidoProductoRequest(521L, null, "Figura A", 1, new BigDecimal("5000.00"), null, null),
                        new PedidoProductoRequest(521L, null, "Figura A", 1, new BigDecimal("5000.00"), null, null)
                )
        );
        assertThatThrownBy(() -> pedidoService.actualizar(52L, idDuplicado))
                .isInstanceOf(BadRequestException.class);

        // Cancelar via PUT no dispara RN-PE-04 y cancela productos activos
        enCurso.setFechaEstimada(fechaSena.plusDays(2));
        PedidoRequest cancelarViaPut = new PedidoRequest(
                null, 1L, null, null, fechaSena.plusDays(2), null, null, null, null, EstadoPedido.CANCELADO,
                null, null, null, null, null,
                List.of(new PedidoProductoRequest(521L, null, "Figura A", 1, new BigDecimal("10000.00"), null, null))
        );
        PedidoResponse canceledViaPut = pedidoService.actualizar(52L, cancelarViaPut);
        assertThat(canceledViaPut.estado()).isEqualTo(EstadoPedido.CANCELADO);
        assertThat(canceledViaPut.productos().get(0).estadoProducto()).isEqualTo(EstadoProducto.CANCELADO);
    }

    @Test
    void eliminarSoftDeletesActivePaymentsToo() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Leo").build();
        Pedido pedido = Pedido.builder()
                .id(60L)
                .numeroPedido(160)
                .cliente(cliente)
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build();
        PagoPedido pagoActivo = PagoPedido.builder()
                .id(601L)
                .pedido(pedido)
                .tipo(TipoPago.SENA)
                .monto(new BigDecimal("5000.00"))
                .medioPago(MedioPago.EFECTIVO)
                .fechaPago(LocalDate.now())
                .build();

        when(pedidoRepository.findByIdAndActivoTrue(60L)).thenReturn(Optional.of(pedido));
        when(pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(60L))
                .thenReturn(List.of(pagoActivo));

        pedidoService.eliminar(60L);

        assertThat(pagoActivo.isActivo()).isFalse();
        assertThat(pagoActivo.getDeletedAt()).isNotNull();
        verify(pagoPedidoRepository).saveAll(List.of(pagoActivo));
        verify(pagoPedidoRepository, never()).delete(any());
        verify(pagoPedidoRepository, never()).deleteById(any());
    }

    @Test
    void actualizarEstadoProductoEnforcesRnPe03WhenPromotingFromSolicitado() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Mica").build();
        Pedido pedido = Pedido.builder()
                .id(70L)
                .numeroPedido(170)
                .cliente(cliente)
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(BigDecimal.ZERO)
                .estado(EstadoPedido.SOLICITADO)
                .excepcionSena(false)
                .build();
        PedidoProducto prod = PedidoProducto.builder()
                .id(701L)
                .descripcionProducto("Item 1")
                .cantidad(1)
                .estadoProducto(EstadoProducto.SOLICITADO)
                .build();
        pedido.agregarProducto(prod);

        when(pedidoRepository.findByIdAndActivoTrue(70L)).thenReturn(Optional.of(pedido));
        when(pedidoProductoRepository.findByIdAndPedidoIdAndActivoTrue(701L, 70L)).thenReturn(Optional.of(prod));

        // Sin sena >= 50% ni excepcionSena -> 422 RN-PE-03
        assertThatThrownBy(() -> pedidoService.actualizarEstadoProducto(
                70L, 701L, new ActualizarEstadoProductoRequest(EstadoProducto.REALIZADO)
        ))
                .isInstanceOf(BusinessRuleException.class)
                .satisfies(ex -> assertThat(((BusinessRuleException) ex).getRuleCode()).isEqualTo("RN-PE-03"));

        // Con excepcionSena = true -> promueve a REALIZADO
        pedido.setExcepcionSena(true);
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));
        PedidoResponse promoted = pedidoService.actualizarEstadoProducto(
                70L, 701L, new ActualizarEstadoProductoRequest(EstadoProducto.REALIZADO)
        );
        assertThat(promoted.estado()).isEqualTo(EstadoPedido.REALIZADO);
    }

    @Test
    void actualizarPreservesSoftDeletedModeloOnExistingItemWhileRejectingOnNewItem() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Camila").build();
        Modelo modeloArchivado = Modelo.builder().id(2L).nombre("Casco Viejo").build();
        modeloArchivado.markDeleted();

        Pedido pedido = Pedido.builder()
                .id(80L)
                .numeroPedido(180)
                .cliente(cliente)
                .estado(EstadoPedido.SOLICITADO)
                .build();
        PedidoProducto itemExistente = PedidoProducto.builder()
                .id(801L)
                .modelo(modeloArchivado)
                .descripcionProducto("Casco")
                .cantidad(1)
                .precioUnitario(new BigDecimal("8000.00"))
                .estadoProducto(EstadoProducto.SOLICITADO)
                .build();
        pedido.agregarProducto(itemExistente);

        when(pedidoRepository.findByIdAndActivoTrue(80L)).thenReturn(Optional.of(pedido));
        when(clienteRepository.findByIdAndActivoTrue(1L)).thenReturn(Optional.of(cliente));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));

        // Mantener el modelo ya asignado al item existente aunque ahora este inactivo
        PedidoRequest editKeepingModel = new PedidoRequest(
                null, 1L, null, null, null, null, null, null, null, null,
                null, null, null, null, "Nota editada",
                List.of(new PedidoProductoRequest(801L, 2L, "Casco ajustado", 1, new BigDecimal("8500.00"), null, null))
        );
        PedidoResponse updated = pedidoService.actualizar(80L, editKeepingModel);
        assertThat(updated.productos().get(0).modeloId()).isEqualTo(2L);
        verify(modeloRepository, never()).findByIdAndActivoTrue(2L);

        // Asignar ese modelo inactivo a un item nuevo sigue fallando con 404
        when(modeloRepository.findByIdAndActivoTrue(2L)).thenReturn(Optional.empty());
        PedidoRequest newItemWithDeletedModel = new PedidoRequest(
                null, 1L, null, null, null, null, null, null, null, null,
                null, null, null, null, null,
                List.of(
                        new PedidoProductoRequest(801L, 2L, "Casco", 1, new BigDecimal("8500.00"), null, null),
                        new PedidoProductoRequest(null, 2L, "Otro casco", 1, new BigDecimal("8500.00"), null, null)
                )
        );
        assertThatThrownBy(() -> pedidoService.actualizar(80L, newItemWithDeletedModel))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void cancelarRejectsRealizadoOrder() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Ana").build();
        Pedido realizado = Pedido.builder()
                .id(90L)
                .numeroPedido(190)
                .cliente(cliente)
                .estado(EstadoPedido.REALIZADO)
                .build();

        when(pedidoRepository.findByIdAndActivoTrue(90L)).thenReturn(Optional.of(realizado));

        assertThatThrownBy(() -> pedidoService.cancelar(90L))
                .isInstanceOf(BadRequestException.class);
        verify(pedidoRepository, never()).save(any());
    }

    @Test
    void crearAndEntregarAndCancelarSynchronizePrintJobs() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Tomi").build();
        when(clienteRepository.findByIdAndActivoTrue(1L)).thenReturn(Optional.of(cliente));
        when(pedidoRepository.findMaxNumeroPedido()).thenReturn(200);
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> {
            Pedido saved = inv.getArgument(0);
            if (saved.getId() == null) {
                saved.setId(91L);
            }
            if (!saved.getProductos().isEmpty() && saved.getProductos().get(0).getId() == null) {
                saved.getProductos().get(0).setId(910L);
            }
            return saved;
        });

        LocalDate base = LocalDate.of(2026, 12, 10);
        PedidoRequest createReq = new PedidoRequest(
                null, 1L, base, base, null,
                new BigDecimal("5000.00"), null, new BigDecimal("10000.00"),
                MedioPago.TRANSFERENCIA, EstadoPedido.PENDIENTE_IMPRESION,
                null, null, null, null, null,
                List.of(new PedidoProductoRequest(null, null, "Llavero", 1, new BigDecimal("10000.00"), null, null))
        );
        when(trabajoImpresionRepository.findAllByPedidoProductoIdAndActivoTrue(910L)).thenReturn(List.of());

        pedidoService.crear(createReq);

        ArgumentCaptor<TrabajoImpresion> createdJobCaptor = ArgumentCaptor.forClass(TrabajoImpresion.class);
        verify(trabajoImpresionRepository).save(createdJobCaptor.capture());
        assertThat(createdJobCaptor.getValue().getEstado()).isEqualTo(EstadoTrabajo.PENDIENTE);

        // Entregar pedido en PENDIENTE_IMPRESION -> marca producto REALIZADO y trabajo IMPRESO
        Pedido enProduccion = Pedido.builder()
                .id(92L)
                .numeroPedido(202)
                .cliente(cliente)
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("10000.00"))
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build();
        PedidoProducto prod = PedidoProducto.builder()
                .id(920L)
                .descripcionProducto("Mate")
                .cantidad(1)
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION)
                .build();
        enProduccion.agregarProducto(prod);
        TrabajoImpresion jobPendiente = TrabajoImpresion.builder()
                .id(9200L)
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.PENDIENTE)
                .build();

        when(pedidoRepository.findByIdAndActivoTrue(92L)).thenReturn(Optional.of(enProduccion));
        when(trabajoImpresionRepository.findAllByPedidoProductoIdAndActivoTrue(920L))
                .thenReturn(List.of(jobPendiente));

        PedidoResponse delivered = pedidoService.entregar(92L, new EntregarPedidoRequest(base.plusDays(3), false, null));
        assertThat(delivered.estado()).isEqualTo(EstadoPedido.ENTREGADO);
        assertThat(prod.getEstadoProducto()).isEqualTo(EstadoProducto.REALIZADO);
        assertThat(jobPendiente.getEstado()).isEqualTo(EstadoTrabajo.IMPRESO);
        assertThat(jobPendiente.getFechaFin()).isNotNull();

        // Eliminar da de baja logica trabajos activos asociados
        TrabajoImpresion jobActivoEliminar = TrabajoImpresion.builder()
                .id(9201L)
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.PENDIENTE)
                .build();
        when(trabajoImpresionRepository.findAllByPedidoProductoPedidoIdAndActivoTrue(92L))
                .thenReturn(List.of(jobActivoEliminar));

        pedidoService.eliminar(92L);
        assertThat(jobActivoEliminar.isActivo()).isFalse();
        assertThat(jobActivoEliminar.getDeletedAt()).isNotNull();
        verify(trabajoImpresionRepository).saveAll(List.of(jobActivoEliminar));
    }
}
