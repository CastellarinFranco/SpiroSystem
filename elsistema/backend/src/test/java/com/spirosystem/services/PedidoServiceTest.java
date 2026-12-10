package com.spirosystem.services;

import com.spirosystem.dto.ActualizarEstadoProductoRequest;
import com.spirosystem.dto.EntregarPedidoRequest;
import com.spirosystem.dto.PedidoProductoRequest;
import com.spirosystem.dto.PedidoRequest;
import com.spirosystem.dto.PedidoResponse;
import com.spirosystem.dto.PedidoResumenResponse;
import com.spirosystem.entities.Cliente;
import com.spirosystem.entities.Modelo;
import com.spirosystem.entities.Pedido;
import com.spirosystem.entities.PedidoProducto;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.EstadoProducto;
import com.spirosystem.enums.MedioPago;
import com.spirosystem.exceptions.BadRequestException;
import com.spirosystem.exceptions.BusinessRuleException;
import com.spirosystem.exceptions.ConflictException;
import com.spirosystem.repository.ClienteRepository;
import com.spirosystem.repository.ModeloRepository;
import com.spirosystem.repository.PedidoProductoRepository;
import com.spirosystem.repository.PedidoRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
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
}
