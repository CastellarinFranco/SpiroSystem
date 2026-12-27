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
import com.spirosystem.enums.ResultadoBitacora;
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
        when(pedidoRepository.findMaxNumeroPedidoActivo()).thenReturn(70);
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
        when(pedidoRepository.findMaxNumeroPedidoActivo()).thenReturn(71);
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
        when(pedidoRepository.findMaxNumeroPedidoActivo()).thenReturn(72);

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
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(20L)).thenReturn(Optional.of(conSaldo));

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
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(21L)).thenReturn(Optional.of(cancelado));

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

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(30L)).thenReturn(Optional.of(pedido));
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

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(40L)).thenReturn(Optional.of(pedido));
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
        when(pedidoRepository.findMaxNumeroPedidoActivo()).thenReturn(70);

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
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(50L)).thenReturn(Optional.of(cancelado));
        assertThatThrownBy(() -> pedidoService.actualizar(50L, dummyReq))
                .isInstanceOf(BadRequestException.class);

        Pedido entregado = Pedido.builder().id(51L).numeroPedido(51).cliente(cliente).estado(EstadoPedido.ENTREGADO).build();
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(51L)).thenReturn(Optional.of(entregado));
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

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(52L)).thenReturn(Optional.of(enCurso));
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

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(60L)).thenReturn(Optional.of(pedido));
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

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(70L)).thenReturn(Optional.of(pedido));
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

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(80L)).thenReturn(Optional.of(pedido));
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

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(90L)).thenReturn(Optional.of(realizado));

        assertThatThrownBy(() -> pedidoService.cancelar(90L))
                .isInstanceOf(BadRequestException.class);
        verify(pedidoRepository, never()).save(any());
    }

    @Test
    void crearAndEntregarAndCancelarSynchronizePrintJobs() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Tomi").build();
        when(clienteRepository.findByIdAndActivoTrue(1L)).thenReturn(Optional.of(cliente));
        when(pedidoRepository.findMaxNumeroPedidoActivo()).thenReturn(200);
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
        when(trabajoImpresionRepository.findAllByPedidoProductoPedidoIdAndActivoTrue(91L)).thenReturn(List.of());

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

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(92L)).thenReturn(Optional.of(enProduccion));
        when(trabajoImpresionRepository.findAllByPedidoProductoPedidoIdAndActivoTrue(92L))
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

    @Test
    void actualizarEstadoProductoRecalculatesTotalFechaSaldadoAndDegradesOrSoftDeletesJobs() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Lucas").build();
        Pedido pedido = Pedido.builder()
                .id(120L)
                .numeroPedido(320)
                .cliente(cliente)
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("5000.00"))
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build();
        PedidoProducto prod1 = PedidoProducto.builder()
                .id(1201L)
                .descripcionProducto("Item A")
                .cantidad(1)
                .precioUnitario(new BigDecimal("5000.00"))
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION)
                .build();
        PedidoProducto prod2 = PedidoProducto.builder()
                .id(1202L)
                .descripcionProducto("Item B")
                .cantidad(1)
                .precioUnitario(new BigDecimal("5000.00"))
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION)
                .build();
        pedido.agregarProducto(prod1);
        pedido.agregarProducto(prod2);

        TrabajoImpresion job1 = TrabajoImpresion.builder()
                .id(1210L).pedidoProducto(prod1).estado(EstadoTrabajo.PENDIENTE).build();
        TrabajoImpresion job2 = TrabajoImpresion.builder()
                .id(1220L).pedidoProducto(prod2).estado(EstadoTrabajo.PENDIENTE).build();

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(120L)).thenReturn(Optional.of(pedido));
        when(pedidoProductoRepository.findByIdAndPedidoIdAndActivoTrue(1202L, 120L)).thenReturn(Optional.of(prod2));
        when(pedidoProductoRepository.findByIdAndPedidoIdAndActivoTrue(1201L, 120L)).thenReturn(Optional.of(prod1));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));
        when(trabajoImpresionRepository.findAllByPedidoProductoPedidoIdAndActivoTrue(120L)).thenReturn(List.of(job1, job2));

        // Cancelar Item B -> nuevo total 5000.00, coincide con pagado 5000.00 => fechaSaldado calculada y job2 eliminado logico
        PedidoResponse afterCancel = pedidoService.actualizarEstadoProducto(
                120L, 1202L, new ActualizarEstadoProductoRequest(EstadoProducto.CANCELADO)
        );
        assertThat(afterCancel.montoTotal()).isEqualByComparingTo("5000.00");
        assertThat(afterCancel.saldoPendiente()).isEqualByComparingTo("0.00");
        assertThat(afterCancel.fechaSaldado()).isNotNull();
        assertThat(job2.isActivo()).isFalse();

        // Completar Item A -> pedido pasa a REALIZADO
        pedidoService.actualizarEstadoProducto(
                120L, 1201L, new ActualizarEstadoProductoRequest(EstadoProducto.REALIZADO)
        );
        assertThat(pedido.getEstado()).isEqualTo(EstadoPedido.REALIZADO);

        // Reactivar Item B en PENDIENTE_IMPRESION -> recalcula total a 10000.00, limpia fechaSaldado y degrada pedido
        PedidoResponse afterReactivate = pedidoService.actualizarEstadoProducto(
                120L, 1202L, new ActualizarEstadoProductoRequest(EstadoProducto.PENDIENTE_IMPRESION)
        );
        assertThat(afterReactivate.montoTotal()).isEqualByComparingTo("10000.00");
        assertThat(afterReactivate.saldoPendiente()).isEqualByComparingTo("5000.00");
        assertThat(afterReactivate.fechaSaldado()).isNull();
        assertThat(afterReactivate.estado()).isEqualTo(EstadoPedido.PENDIENTE_IMPRESION);

        // Revertir Item A a SOLICITADO -> preserva trabajo ya IMPRESO (no borra historial) y preserva total manual fuera de cancelacion
        pedido.setMontoTotal(new BigDecimal("9200.00"));
        PedidoResponse backSolicitado = pedidoService.actualizarEstadoProducto(
                120L, 1201L, new ActualizarEstadoProductoRequest(EstadoProducto.SOLICITADO)
        );
        assertThat(backSolicitado.montoTotal()).isEqualByComparingTo("9200.00");
        assertThat(job1.getEstado()).isEqualTo(EstadoTrabajo.IMPRESO);
        assertThat(job1.isActivo()).isTrue();
        assertThat(job1.getDeletedAt()).isNull();
    }

    @Test
    void actualizarBlocksRealizadoToCanceladoPreservesTotalOnCancelAndKeepsImpresoJob() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Nora").build();
        Pedido realizado = Pedido.builder()
                .id(130L)
                .numeroPedido(330)
                .cliente(cliente)
                .estado(EstadoPedido.REALIZADO)
                .build();
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(130L)).thenReturn(Optional.of(realizado));

        PedidoRequest cancelRealizadoReq = new PedidoRequest(
                null, 1L, null, null, null, null, null, null, null, EstadoPedido.CANCELADO,
                null, null, null, null, null,
                List.of(new PedidoProductoRequest(null, null, "Item", 1, new BigDecimal("4000.00"), null, null))
        );
        assertThatThrownBy(() -> pedidoService.actualizar(130L, cancelRealizadoReq))
                .isInstanceOf(BadRequestException.class);

        // Cancelar pedido PENDIENTE_IMPRESION via PUT sin montoTotal preserva montoTotal y fechaSaldado historicos
        LocalDate fechaSaldado = LocalDate.of(2026, 12, 8);
        Pedido pendiente = Pedido.builder()
                .id(131L)
                .numeroPedido(331)
                .cliente(cliente)
                .fechaSolicitado(LocalDate.of(2026, 12, 5))
                .montoTotal(new BigDecimal("9500.00"))
                .montoPagado(new BigDecimal("9500.00"))
                .fechaSaldado(fechaSaldado)
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build();
        PedidoProducto prodConFallo = PedidoProducto.builder()
                .id(1311L)
                .descripcionProducto("Soporte")
                .cantidad(1)
                .precioUnitario(new BigDecimal("9500.00"))
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION)
                .build();
        pendiente.agregarProducto(prodConFallo);

        when(clienteRepository.findByIdAndActivoTrue(1L)).thenReturn(Optional.of(cliente));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(131L)).thenReturn(Optional.of(pendiente));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));
        when(trabajoImpresionRepository.findAllByPedidoProductoPedidoIdAndActivoTrue(131L)).thenReturn(List.of());

        PedidoResponse canceledByPut = pedidoService.actualizar(131L, new PedidoRequest(
                null, 1L, LocalDate.of(2026, 12, 5), null, null, null, null, null, null,
                EstadoPedido.CANCELADO, null, null, null, null, null,
                List.of(new PedidoProductoRequest(1311L, null, "Soporte", 1, new BigDecimal("9500.00"), null, EstadoProducto.CANCELADO))
        ));
        assertThat(canceledByPut.montoTotal()).isEqualByComparingTo("9500.00");
        assertThat(canceledByPut.fechaSaldado()).isEqualTo(fechaSaldado);

        // syncTrabajosForPedido no sobrescribe un trabajo IMPRESO previo al pasar a IMPRIMIENDO
        Pedido conTrabajoImpreso = Pedido.builder()
                .id(132L)
                .numeroPedido(332)
                .cliente(cliente)
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("5000.00"))
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build();
        PedidoProducto itemReimpresion = PedidoProducto.builder()
                .id(1321L)
                .descripcionProducto("Figura")
                .cantidad(1)
                .precioUnitario(new BigDecimal("10000.00"))
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION)
                .build();
        conTrabajoImpreso.agregarProducto(itemReimpresion);
        java.time.Instant fechaFinPrevia = java.time.Instant.parse("2026-12-09T14:00:00Z");
        TrabajoImpresion intentoImpreso = TrabajoImpresion.builder()
                .id(1390L)
                .pedidoProducto(itemReimpresion)
                .estado(EstadoTrabajo.IMPRESO)
                .resultadoBitacora(ResultadoBitacora.BIEN)
                .fechaFin(fechaFinPrevia)
                .build();

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(132L)).thenReturn(Optional.of(conTrabajoImpreso));
        when(pedidoProductoRepository.findByIdAndPedidoIdAndActivoTrue(1321L, 132L))
                .thenReturn(Optional.of(itemReimpresion));
        when(trabajoImpresionRepository.findAllByPedidoProductoPedidoIdAndActivoTrue(132L))
                .thenReturn(List.of(intentoImpreso));

        pedidoService.actualizarEstadoProducto(
                132L, 1321L, new ActualizarEstadoProductoRequest(EstadoProducto.IMPRIMIENDO)
        );
        assertThat(intentoImpreso.getEstado()).isEqualTo(EstadoTrabajo.IMPRESO);
        assertThat(intentoImpreso.getFechaFin()).isEqualTo(fechaFinPrevia);
        ArgumentCaptor<TrabajoImpresion> newJobCaptor = ArgumentCaptor.forClass(TrabajoImpresion.class);
        verify(trabajoImpresionRepository).save(newJobCaptor.capture());
        assertThat(newJobCaptor.getValue().getEstado()).isEqualTo(EstadoTrabajo.IMPRIMIENDO);
        assertThat(newJobCaptor.getValue().getResultadoBitacora()).isNull();

        // Tampoco da de baja logica un trabajo IMPRESO al cancelar el pedido
        pedidoService.cancelar(132L);
        assertThat(intentoImpreso.isActivo()).isTrue();
        verify(trabajoImpresionRepository, never()).saveAll(any());
    }

    @Test
    void entregarBlocksRedeliveryMergesExceptionNotesAndUpdateAllowsUnchangedFechaEstimada() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Beto").build();
        Pedido yaEntregado = Pedido.builder()
                .id(140L).numeroPedido(340).cliente(cliente)
                .estado(EstadoPedido.ENTREGADO)
                .montoTotal(new BigDecimal("1000.00"))
                .montoPagado(new BigDecimal("1000.00"))
                .build();
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(140L)).thenReturn(Optional.of(yaEntregado));
        assertThatThrownBy(() -> pedidoService.entregar(140L, new EntregarPedidoRequest(LocalDate.now(), false, null)))
                .isInstanceOf(BadRequestException.class);

        // Fusiona notasExcepcion al entregar sin sobrescribir la nota de sena previa
        Pedido realizado = Pedido.builder()
                .id(141L).numeroPedido(341).cliente(cliente)
                .estado(EstadoPedido.REALIZADO)
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("2000.00"))
                .excepcionSena(true)
                .notasExcepcion("Sena acordada 20%")
                .build();
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(141L)).thenReturn(Optional.of(realizado));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));
        when(trabajoImpresionRepository.findAllByPedidoProductoPedidoIdAndActivoTrue(141L)).thenReturn(List.of());

        PedidoResponse delivered = pedidoService.entregar(
                141L,
                new EntregarPedidoRequest(LocalDate.of(2026, 12, 14), true, "Retira hoy y paga viernes")
        );
        assertThat(delivered.notasExcepcion()).isEqualTo("Sena acordada 20% · Retira hoy y paga viernes");

        // No duplica prefijo si el frontend ya envio notas fusionadas
        Pedido conNotaPrevia = Pedido.builder()
                .id(143L).numeroPedido(343).cliente(cliente)
                .estado(EstadoPedido.REALIZADO)
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("2000.00"))
                .excepcionSena(true)
                .notasExcepcion("Sena acordada 20%")
                .build();
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(143L)).thenReturn(Optional.of(conNotaPrevia));
        when(trabajoImpresionRepository.findAllByPedidoProductoPedidoIdAndActivoTrue(143L)).thenReturn(List.of());
        PedidoResponse deliveredNoDup = pedidoService.entregar(
                143L,
                new EntregarPedidoRequest(LocalDate.of(2026, 12, 14), true, "Sena acordada 20% · Paga viernes")
        );
        assertThat(deliveredNoDup.notasExcepcion()).isEqualTo("Sena acordada 20% · Paga viernes");

        // Crear pedido CANCELADO con pago inicial > 0 falla
        when(clienteRepository.findByIdAndActivoTrue(1L)).thenReturn(Optional.of(cliente));
        when(pedidoRepository.findMaxNumeroPedidoActivo()).thenReturn(341);
        PedidoRequest canceledWithPayment = new PedidoRequest(
                null, 1L, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 15),
                new BigDecimal("5000.00"), null, new BigDecimal("10000.00"), MedioPago.EFECTIVO,
                EstadoPedido.CANCELADO, null, null, null, null, null,
                List.of(new PedidoProductoRequest(null, null, "Item", 1, new BigDecimal("10000.00"), null, null))
        );
        assertThatThrownBy(() -> pedidoService.crear(canceledWithPayment))
                .isInstanceOf(BadRequestException.class);

        // Actualizar solo notas con fechaEstimada sin cambios respecto a pedido guardado no dispara falso 422 RN-PE-04
        LocalDate fechaSol = LocalDate.of(2026, 12, 1);
        LocalDate fechaSen = LocalDate.of(2026, 12, 10);
        LocalDate fechaEstOriginal = LocalDate.of(2026, 12, 14); // 4 dias desde fechaSen (<7), pero valida desde fechaSol (13) y sin cambios
        Pedido conSenaTardia = Pedido.builder()
                .id(142L).numeroPedido(342).cliente(cliente)
                .fechaSolicitado(fechaSol)
                .fechaSenado(fechaSen)
                .fechaEstimada(fechaEstOriginal)
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("5000.00"))
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build();
        PedidoProducto prod = PedidoProducto.builder()
                .id(1421L).descripcionProducto("Pieza").cantidad(1)
                .precioUnitario(new BigDecimal("10000.00")).estadoProducto(EstadoProducto.PENDIENTE_IMPRESION)
                .build();
        conSenaTardia.agregarProducto(prod);
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(142L)).thenReturn(Optional.of(conSenaTardia));
        when(trabajoImpresionRepository.findAllByPedidoProductoPedidoIdAndActivoTrue(142L)).thenReturn(List.of());

        PedidoResponse updatedNotasOnly = pedidoService.actualizar(142L, new PedidoRequest(
                null, 1L, fechaSol, fechaSen, fechaEstOriginal, null, null, new BigDecimal("10000.00"),
                null, EstadoPedido.PENDIENTE_IMPRESION, false, false, false, null, "Nota editada",
                List.of(new PedidoProductoRequest(1421L, null, "Pieza", 1, new BigDecimal("10000.00"), null, EstadoProducto.PENDIENTE_IMPRESION))
        ));
        assertThat(updatedNotasOnly.notas()).isEqualTo("Nota editada");
    }

    @Test
    void entregarAndActualizarBlockSolicitadoOrders() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Mario").build();
        Pedido solicitadoSinPrecio = Pedido.builder()
                .id(150L)
                .numeroPedido(69)
                .cliente(cliente)
                .estado(EstadoPedido.SOLICITADO)
                .montoTotal(null)
                .montoPagado(BigDecimal.ZERO)
                .build();
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(150L)).thenReturn(Optional.of(solicitadoSinPrecio));

        assertThatThrownBy(() -> pedidoService.entregar(150L, new EntregarPedidoRequest(null, false, null)))
                .isInstanceOf(BadRequestException.class);

        Pedido solicitadoConPrecio = Pedido.builder()
                .id(151L)
                .numeroPedido(68)
                .cliente(cliente)
                .estado(EstadoPedido.SOLICITADO)
                .montoTotal(new BigDecimal("15000.00"))
                .montoPagado(BigDecimal.ZERO)
                .build();
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(151L)).thenReturn(Optional.of(solicitadoConPrecio));

        assertThatThrownBy(() -> pedidoService.entregar(
                151L,
                new EntregarPedidoRequest(LocalDate.of(2026, 12, 15), true, "Excepcion")
        ))
                .isInstanceOf(BadRequestException.class);

        PedidoRequest updateToEntregadoReq = new PedidoRequest(
                68, 1L, LocalDate.of(2026, 12, 10), null, null, null, null, new BigDecimal("15000.00"),
                null, EstadoPedido.ENTREGADO, false, false, true, "Excepcion", null,
                List.of(new PedidoProductoRequest(null, null, "Pieza", 1, new BigDecimal("15000.00"), null, null))
        );
        assertThatThrownBy(() -> pedidoService.actualizar(151L, updateToEntregadoReq))
                .isInstanceOf(BadRequestException.class);

        verify(pedidoRepository, never()).save(any(Pedido.class));
    }

    @Test
    void crearSkipsOccupiedSequenceNumberUntilFree() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Ana").build();
        when(clienteRepository.findByIdAndActivoTrue(1L)).thenReturn(Optional.of(cliente));
        when(pedidoRepository.findMaxNumeroPedidoActivo()).thenReturn(70);
        when(pedidoRepository.existsByNumeroPedido(71)).thenReturn(true);
        when(pedidoRepository.existsByNumeroPedido(72)).thenReturn(false);
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> {
            Pedido p = inv.getArgument(0);
            p.setId(200L);
            return p;
        });

        PedidoResponse response = pedidoService.crear(new PedidoRequest(
                null, 1L, LocalDate.of(2026, 12, 10), null, null,
                null, null, null, null, EstadoPedido.SOLICITADO,
                false, false, false, null, null,
                List.of(new PedidoProductoRequest(null, null, "Llavero", 1, null, null, null))
        ));

        assertThat(response.numeroPedido()).isEqualTo(72);
        verify(pedidoRepository, times(1)).findMaxNumeroPedidoActivo();
    }

    @Test
    void enforcesMediumCoherenceAndValidationGuards() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Ana").build();
        when(clienteRepository.findByIdAndActivoTrue(1L)).thenReturn(Optional.of(cliente));
        when(pedidoRepository.findMaxNumeroPedidoActivo()).thenReturn(899);

        // 1. No se puede cancelar el ultimo producto activo del pedido
        Pedido unico = Pedido.builder()
                .id(200L).numeroPedido(500).cliente(cliente)
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("5000.00"))
                .build();
        PedidoProducto prodUnico = PedidoProducto.builder()
                .id(2001L).descripcionProducto("Unico").cantidad(1)
                .precioUnitario(new BigDecimal("10000.00"))
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION).build();
        unico.agregarProducto(prodUnico);
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(200L)).thenReturn(Optional.of(unico));
        when(pedidoProductoRepository.findByIdAndPedidoIdAndActivoTrue(2001L, 200L)).thenReturn(Optional.of(prodUnico));

        assertThatThrownBy(() -> pedidoService.actualizarEstadoProducto(
                200L, 2001L, new ActualizarEstadoProductoRequest(EstadoProducto.CANCELADO)
        )).isInstanceOf(BadRequestException.class);

        // 2. Pasar producto de SOLICITADO a PENDIENTE_IMPRESION sin sena exige RN-PE-03
        Pedido solicitado = Pedido.builder()
                .id(201L).numeroPedido(501).cliente(cliente)
                .estado(EstadoPedido.SOLICITADO)
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(BigDecimal.ZERO)
                .build();
        PedidoProducto prodSol = PedidoProducto.builder()
                .id(2011L).descripcionProducto("Figura").cantidad(1)
                .precioUnitario(new BigDecimal("10000.00"))
                .estadoProducto(EstadoProducto.SOLICITADO).build();
        solicitado.agregarProducto(prodSol);
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(201L)).thenReturn(Optional.of(solicitado));
        when(pedidoProductoRepository.findByIdAndPedidoIdAndActivoTrue(2011L, 201L)).thenReturn(Optional.of(prodSol));

        assertThatThrownBy(() -> pedidoService.actualizarEstadoProducto(
                201L, 2011L, new ActualizarEstadoProductoRequest(EstadoProducto.PENDIENTE_IMPRESION)
        )).isInstanceOf(BusinessRuleException.class);

        // 3. Overflow NUMERIC(12,2) en cantidad * precioUnitario -> BadRequestException
        PedidoRequest overflowReq = new PedidoRequest(
                null, 1L, LocalDate.of(2026, 12, 10), null, null,
                null, null, null, null, EstadoPedido.SOLICITADO,
                false, false, false, null, null,
                List.of(new PedidoProductoRequest(null, null, "Gigante", 10, new BigDecimal("5000000000.00"), null, null))
        );
        assertThatThrownBy(() -> pedidoService.crear(overflowReq))
                .isInstanceOf(BadRequestException.class);

        // 4. Filtro rapido invalido en listar() falla incluso si no hay pedidos
        assertThatThrownBy(() -> pedidoService.listar(null, null, null, "INEXISTENTE"))
                .isInstanceOf(BadRequestException.class);

        // 5. Cambiar fechaSolicitado (sin fechaSenado) dejando fechaEstimada fuera de ventana dispara RN-PE-04
        LocalDate fechaSolOrig = LocalDate.of(2026, 12, 1);
        LocalDate fechaEstOrig = LocalDate.of(2026, 12, 15);
        Pedido paraPlazo = Pedido.builder()
                .id(202L).numeroPedido(502).cliente(cliente)
                .fechaSolicitado(fechaSolOrig)
                .fechaEstimada(fechaEstOrig)
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(BigDecimal.ZERO)
                .estado(EstadoPedido.SOLICITADO)
                .build();
        PedidoProducto prodPlazo = PedidoProducto.builder()
                .id(2021L).descripcionProducto("Item").cantidad(1)
                .precioUnitario(new BigDecimal("10000.00"))
                .estadoProducto(EstadoProducto.SOLICITADO).build();
        paraPlazo.agregarProducto(prodPlazo);
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(202L)).thenReturn(Optional.of(paraPlazo));

        PedidoRequest moveBaseReq = new PedidoRequest(
                502, 1L, LocalDate.of(2026, 12, 12), null, fechaEstOrig,
                null, null, new BigDecimal("10000.00"), null, EstadoPedido.SOLICITADO,
                false, false, false, null, null,
                List.of(new PedidoProductoRequest(2021L, null, "Item", 1, new BigDecimal("10000.00"), null, EstadoProducto.SOLICITADO))
        );
        assertThatThrownBy(() -> pedidoService.actualizar(202L, moveBaseReq))
                .isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void actualizarToPendienteImpresionSyncsItemsFromSolicitadoAndRealizado() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Sofia").build();
        Pedido solicitado = Pedido.builder()
                .id(210L).numeroPedido(510).cliente(cliente)
                .fechaSolicitado(LocalDate.of(2026, 12, 10))
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("5000.00"))
                .estado(EstadoPedido.SOLICITADO)
                .build();
        PedidoProducto prodSol = PedidoProducto.builder()
                .id(2101L).descripcionProducto("Item A").cantidad(1)
                .precioUnitario(new BigDecimal("10000.00"))
                .estadoProducto(EstadoProducto.SOLICITADO).build();
        solicitado.agregarProducto(prodSol);

        when(clienteRepository.findByIdAndActivoTrue(1L)).thenReturn(Optional.of(cliente));
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(210L)).thenReturn(Optional.of(solicitado));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));
        when(trabajoImpresionRepository.findAllByPedidoProductoPedidoIdAndActivoTrue(210L)).thenReturn(List.of());

        PedidoResponse toPend = pedidoService.actualizar(210L, new PedidoRequest(
                510, 1L, LocalDate.of(2026, 12, 10), null, LocalDate.of(2026, 12, 24),
                null, null, new BigDecimal("10000.00"), null, EstadoPedido.PENDIENTE_IMPRESION,
                false, false, false, null, null,
                List.of(new PedidoProductoRequest(2101L, null, "Item A", 1, new BigDecimal("10000.00"), null, EstadoProducto.SOLICITADO))
        ));
        assertThat(toPend.estado()).isEqualTo(EstadoPedido.PENDIENTE_IMPRESION);
        assertThat(toPend.productos().get(0).estadoProducto()).isEqualTo(EstadoProducto.PENDIENTE_IMPRESION);

        // REALIZADO -> PENDIENTE_IMPRESION when payload keeps items as REALIZADO demotes items and stays PENDIENTE_IMPRESION
        Pedido realizado = Pedido.builder()
                .id(211L).numeroPedido(511).cliente(cliente)
                .fechaSolicitado(LocalDate.of(2026, 12, 10))
                .fechaEstimada(LocalDate.of(2026, 12, 24))
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("10000.00"))
                .estado(EstadoPedido.REALIZADO)
                .build();
        PedidoProducto prodReal = PedidoProducto.builder()
                .id(2111L).descripcionProducto("Item B").cantidad(1)
                .precioUnitario(new BigDecimal("10000.00"))
                .estadoProducto(EstadoProducto.REALIZADO).build();
        realizado.agregarProducto(prodReal);

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(211L)).thenReturn(Optional.of(realizado));
        when(trabajoImpresionRepository.findAllByPedidoProductoPedidoIdAndActivoTrue(211L)).thenReturn(List.of());

        PedidoResponse demoted = pedidoService.actualizar(211L, new PedidoRequest(
                511, 1L, LocalDate.of(2026, 12, 10), null, LocalDate.of(2026, 12, 24),
                null, null, new BigDecimal("10000.00"), null, EstadoPedido.PENDIENTE_IMPRESION,
                false, false, false, null, null,
                List.of(new PedidoProductoRequest(2111L, null, "Item B", 1, new BigDecimal("10000.00"), null, EstadoProducto.REALIZADO))
        ));
        assertThat(demoted.estado()).isEqualTo(EstadoPedido.PENDIENTE_IMPRESION);
        assertThat(demoted.productos().get(0).estadoProducto()).isEqualTo(EstadoProducto.PENDIENTE_IMPRESION);
    }

    @Test
    void actualizarEstadoProductoRecalculatesBeforeDepositCheckDemotesOnCancelAndSetsDefaultFechaEstimada() {
        Cliente cliente = Cliente.builder().id(1L).apodo("Elena").build();

        // 1. Reactivating CANCELED item on PENDIENTE_IMPRESION order revalidates RN-PE-03 against new higher total
        Pedido conCancelado = Pedido.builder()
                .id(220L).numeroPedido(520).cliente(cliente)
                .fechaSolicitado(LocalDate.of(2026, 12, 10))
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("5000.00"))
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build();
        PedidoProducto activo = PedidoProducto.builder()
                .id(2201L).descripcionProducto("A").cantidad(1)
                .precioUnitario(new BigDecimal("10000.00"))
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION).build();
        PedidoProducto cancelado = PedidoProducto.builder()
                .id(2202L).descripcionProducto("B").cantidad(1)
                .precioUnitario(new BigDecimal("10000.00"))
                .estadoProducto(EstadoProducto.CANCELADO).build();
        conCancelado.agregarProducto(activo);
        conCancelado.agregarProducto(cancelado);

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(220L)).thenReturn(Optional.of(conCancelado));
        when(pedidoProductoRepository.findByIdAndPedidoIdAndActivoTrue(2202L, 220L)).thenReturn(Optional.of(cancelado));

        assertThatThrownBy(() -> pedidoService.actualizarEstadoProducto(
                220L, 2202L, new ActualizarEstadoProductoRequest(EstadoProducto.PENDIENTE_IMPRESION)
        )).isInstanceOf(BusinessRuleException.class);

        // 2. Canceling last in-production item when sibling is SOLICITADO reverts order to SOLICITADO
        Pedido mixto = Pedido.builder()
                .id(221L).numeroPedido(521).cliente(cliente)
                .fechaSolicitado(LocalDate.of(2026, 12, 10))
                .montoTotal(new BigDecimal("20000.00"))
                .montoPagado(BigDecimal.ZERO)
                .excepcionSena(true)
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build();
        PedidoProducto enProd = PedidoProducto.builder()
                .id(2211L).descripcionProducto("Prod").cantidad(1)
                .precioUnitario(new BigDecimal("10000.00"))
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION).build();
        PedidoProducto sol = PedidoProducto.builder()
                .id(2212L).descripcionProducto("Sol").cantidad(1)
                .precioUnitario(new BigDecimal("10000.00"))
                .estadoProducto(EstadoProducto.SOLICITADO).build();
        mixto.agregarProducto(enProd);
        mixto.agregarProducto(sol);

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(221L)).thenReturn(Optional.of(mixto));
        when(pedidoProductoRepository.findByIdAndPedidoIdAndActivoTrue(2211L, 221L)).thenReturn(Optional.of(enProd));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));
        when(trabajoImpresionRepository.findAllByPedidoProductoPedidoIdAndActivoTrue(221L)).thenReturn(List.of());

        PedidoResponse reverted = pedidoService.actualizarEstadoProducto(
                221L, 2211L, new ActualizarEstadoProductoRequest(EstadoProducto.CANCELADO)
        );
        assertThat(reverted.estado()).isEqualTo(EstadoPedido.SOLICITADO);

        // 3. Promoting SOLICITADO order with null fechaEstimada via item sets fechaBase + 14 days
        LocalDate fechaSol = LocalDate.of(2026, 12, 10);
        Pedido sinFecha = Pedido.builder()
                .id(222L).numeroPedido(522).cliente(cliente)
                .fechaSolicitado(fechaSol)
                .fechaEstimada(null)
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("5000.00"))
                .estado(EstadoPedido.SOLICITADO)
                .build();
        PedidoProducto itemSinFecha = PedidoProducto.builder()
                .id(2221L).descripcionProducto("Unico").cantidad(1)
                .precioUnitario(new BigDecimal("10000.00"))
                .estadoProducto(EstadoProducto.SOLICITADO).build();
        sinFecha.agregarProducto(itemSinFecha);

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(222L)).thenReturn(Optional.of(sinFecha));
        when(pedidoProductoRepository.findByIdAndPedidoIdAndActivoTrue(2221L, 222L)).thenReturn(Optional.of(itemSinFecha));
        when(trabajoImpresionRepository.findAllByPedidoProductoPedidoIdAndActivoTrue(222L)).thenReturn(List.of());

        PedidoResponse promoted = pedidoService.actualizarEstadoProducto(
                222L, 2221L, new ActualizarEstadoProductoRequest(EstadoProducto.PENDIENTE_IMPRESION)
        );
        assertThat(promoted.estado()).isEqualTo(EstadoPedido.PENDIENTE_IMPRESION);
        assertThat(promoted.fechaEstimada()).isEqualTo(fechaSol.plusDays(14));
    }
}
