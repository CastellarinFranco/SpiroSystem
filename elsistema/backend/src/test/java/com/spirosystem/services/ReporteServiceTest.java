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
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReporteServiceTest {

    @Mock
    private PedidoRepository pedidoRepository;

    @Mock
    private PedidoProductoRepository pedidoProductoRepository;

    @InjectMocks
    private ReporteService reporteService;

    private Cliente buildCliente(Long id, String nombre, String apodo, boolean activo) {
        Cliente c = Cliente.builder()
                .id(id)
                .nombreCompleto(nombre)
                .apodo(apodo)
                .whatsapp("+549351" + id)
                .instagram("@cli" + id)
                .build();
        c.setActivo(activo);
        return c;
    }

    private Modelo buildModelo(Long id, String nombre, String categoria, boolean activo) {
        Modelo m = Modelo.builder()
                .id(id)
                .nombre(nombre)
                .categoria(categoria)
                .build();
        m.setActivo(activo);
        return m;
    }

    private Pedido buildPedido(
            Long id,
            Integer numero,
            Cliente cliente,
            LocalDate fechaSolicitado,
            LocalDate fechaEstimada,
            BigDecimal montoTotal,
            BigDecimal montoPagado,
            EstadoPedido estado,
            boolean excepcionEntrega
    ) {
        return Pedido.builder()
                .id(id)
                .numeroPedido(numero)
                .cliente(cliente)
                .fechaSolicitado(fechaSolicitado)
                .fechaEstimada(fechaEstimada)
                .montoTotal(montoTotal)
                .montoPagado(montoPagado)
                .estado(estado)
                .excepcionEntrega(excepcionEntrega)
                .build();
    }

    @Test
    void clientesFrecuentesFiltersDatesExcludesCanceledAndInactiveAndValidatesInputs() {
        Cliente ana = buildCliente(1L, "Ana Gomez", "Anita", true);
        Cliente carlos = buildCliente(2L, null, "Carlitos", true);
        Cliente inactivo = buildCliente(3L, "Baja", null, false);

        Pedido p1 = buildPedido(10L, 10, ana, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 15),
                new BigDecimal("20000"), new BigDecimal("10000"), EstadoPedido.PENDIENTE_IMPRESION, false);
        Pedido p2 = buildPedido(11L, 11, ana, LocalDate.of(2026, 12, 10), LocalDate.of(2026, 12, 24),
                null, BigDecimal.ZERO, EstadoPedido.SOLICITADO, false);
        Pedido p3Canceled = buildPedido(12L, 12, ana, LocalDate.of(2026, 12, 11), null,
                new BigDecimal("50000"), BigDecimal.ZERO, EstadoPedido.CANCELADO, false);
        Pedido p4Carlos = buildPedido(13L, 13, carlos, LocalDate.of(2026, 12, 5), LocalDate.of(2026, 12, 19),
                new BigDecimal("35000"), new BigDecimal("35000"), EstadoPedido.ENTREGADO, false);
        Pedido p5OutOfRange = buildPedido(14L, 14, carlos, LocalDate.of(2026, 11, 15), LocalDate.of(2026, 11, 29),
                new BigDecimal("15000"), new BigDecimal("15000"), EstadoPedido.ENTREGADO, false);
        Pedido p6InactiveClient = buildPedido(15L, 15, inactivo, LocalDate.of(2026, 12, 8), null,
                new BigDecimal("9000"), BigDecimal.ZERO, EstadoPedido.SOLICITADO, false);

        when(pedidoRepository.findActivosParaClientesFrecuentes(
                LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31)))
                .thenReturn(List.of(p1, p2, p3Canceled, p4Carlos, p5OutOfRange, p6InactiveClient));
        when(pedidoRepository.findActivosParaClientesFrecuentes(null, null))
                .thenReturn(List.of(p1, p2, p3Canceled, p4Carlos, p5OutOfRange, p6InactiveClient));

        List<ClienteFrecuenteResponse> result = reporteService.clientesFrecuentes(
                LocalDate.of(2026, 12, 1),
                LocalDate.of(2026, 12, 31),
                null
        );

        assertThat(result).hasSize(2);
        assertThat(result.get(0).clienteDisplay()).isEqualTo("Ana Gomez");
        assertThat(result.get(0).cantidadPedidos()).isEqualTo(2);
        assertThat(result.get(0).montoTotalFacturado()).isEqualByComparingTo("20000");
        assertThat(result.get(0).montoTotalPagado()).isEqualByComparingTo("10000");
        assertThat(result.get(0).ultimoPedido()).isEqualTo(LocalDate.of(2026, 12, 10));

        assertThat(result.get(1).clienteDisplay()).isEqualTo("Carlitos");
        assertThat(result.get(1).cantidadPedidos()).isEqualTo(1);

        List<ClienteFrecuenteResponse> limited = reporteService.clientesFrecuentes(null, null, 1);
        assertThat(limited).hasSize(1);

        assertThatThrownBy(() -> reporteService.clientesFrecuentes(
                LocalDate.of(2026, 12, 20),
                LocalDate.of(2026, 12, 1),
                null
        )).isInstanceOf(BadRequestException.class);

        assertThatThrownBy(() -> reporteService.clientesFrecuentes(null, null, 0))
                .isInstanceOf(BadRequestException.class);
    }

    @Test
    void modelosMasVendidosAggregatesUnitsDistinctOrdersAndRevenue() {
        Cliente ana = buildCliente(1L, "Ana Gomez", null, true);
        Modelo dragon = buildModelo(4L, "Dragon Articulado", "Decoracion", true);
        Modelo mate = buildModelo(5L, "Mate Imperial", "Mates", true);
        Modelo borrado = buildModelo(6L, "Modelo Inactivo", null, false);

        Pedido p1 = buildPedido(10L, 10, ana, LocalDate.of(2026, 12, 5), null,
                new BigDecimal("30000"), BigDecimal.ZERO, EstadoPedido.PENDIENTE_IMPRESION, false);
        Pedido p2 = buildPedido(11L, 11, ana, LocalDate.of(2026, 12, 6), null,
                new BigDecimal("24000"), BigDecimal.ZERO, EstadoPedido.REALIZADO, false);
        Pedido pCancel = buildPedido(12L, 12, ana, LocalDate.of(2026, 12, 7), null,
                new BigDecimal("50000"), BigDecimal.ZERO, EstadoPedido.CANCELADO, false);

        PedidoProducto i1 = PedidoProducto.builder().id(101L).pedido(p1).modelo(dragon)
                .descripcionProducto("Dragon").cantidad(2).precioUnitario(new BigDecimal("10000"))
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION).build();
        PedidoProducto i2 = PedidoProducto.builder().id(102L).pedido(p1).modelo(dragon)
                .descripcionProducto("Dragon mini").cantidad(1).precioUnitario(null)
                .estadoProducto(EstadoProducto.SOLICITADO).build();
        PedidoProducto i3 = PedidoProducto.builder().id(103L).pedido(p2).modelo(mate)
                .descripcionProducto("Mate").cantidad(2).precioUnitario(new BigDecimal("12000"))
                .estadoProducto(EstadoProducto.REALIZADO).build();
        PedidoProducto iCanceledItem = PedidoProducto.builder().id(104L).pedido(p1).modelo(mate)
                .descripcionProducto("Mate cancelado").cantidad(5).precioUnitario(new BigDecimal("12000"))
                .estadoProducto(EstadoProducto.CANCELADO).build();
        PedidoProducto iCanceledOrder = PedidoProducto.builder().id(105L).pedido(pCancel).modelo(dragon)
                .descripcionProducto("Dragon cancelado").cantidad(9).precioUnitario(new BigDecimal("10000"))
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION).build();
        PedidoProducto iUnlinked = PedidoProducto.builder().id(106L).pedido(p1).modelo(null)
                .descripcionProducto("Custom").cantidad(4).precioUnitario(new BigDecimal("5000"))
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION).build();
        PedidoProducto iInactiveModel = PedidoProducto.builder().id(107L).pedido(p1).modelo(borrado)
                .descripcionProducto("Borrado").cantidad(3).precioUnitario(new BigDecimal("5000"))
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION).build();

        when(pedidoProductoRepository.findActivosParaModelosMasVendidos(
                LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 31)))
                .thenReturn(List.of(i1, i2, i3, iCanceledItem, iCanceledOrder, iUnlinked, iInactiveModel));

        List<ModeloMasVendidoResponse> result = reporteService.modelosMasVendidos(
                LocalDate.of(2026, 12, 1),
                LocalDate.of(2026, 12, 31),
                null
        );

        assertThat(result).hasSize(2);
        assertThat(result.get(0).nombre()).isEqualTo("Dragon Articulado");
        assertThat(result.get(0).unidadesVendidas()).isEqualTo(3);
        assertThat(result.get(0).cantidadPedidos()).isEqualTo(1);
        assertThat(result.get(0).ingresosGenerados()).isEqualByComparingTo("20000");

        assertThat(result.get(1).nombre()).isEqualTo("Mate Imperial");
        assertThat(result.get(1).unidadesVendidas()).isEqualTo(2);
        assertThat(result.get(1).ingresosGenerados()).isEqualByComparingTo("24000");
    }

    @Test
    void pendientesImpresionAndSaldosPendientesOrderAndFlagOverdueAndExceptions() {
        Cliente ana = buildCliente(1L, "Ana Gomez", null, true);
        LocalDate yesterday = LocalDate.now().minusDays(1);
        LocalDate tomorrow = LocalDate.now().plusDays(5);

        Pedido overdueOrder = buildPedido(10L, 71, ana, LocalDate.now().minusDays(10), yesterday,
                new BigDecimal("20000"), new BigDecimal("10000"), EstadoPedido.PENDIENTE_IMPRESION, false);
        Pedido deliveredWithExcepcion = buildPedido(11L, 69, ana, LocalDate.now().minusDays(15), yesterday,
                new BigDecimal("18000"), BigDecimal.ZERO, EstadoPedido.ENTREGADO, true);
        Pedido aCotizarOrder = buildPedido(12L, 75, ana, LocalDate.now(), null,
                null, BigDecimal.ZERO, EstadoPedido.SOLICITADO, false);
        Pedido paidOrder = buildPedido(13L, 73, ana, LocalDate.now().minusDays(5), tomorrow,
                new BigDecimal("24000"), new BigDecimal("24000"), EstadoPedido.REALIZADO, false);
        Pedido canceledOrder = buildPedido(14L, 70, ana, LocalDate.now().minusDays(5), yesterday,
                new BigDecimal("10000"), BigDecimal.ZERO, EstadoPedido.CANCELADO, false);

        PedidoProducto prodOverdue = PedidoProducto.builder().id(101L).pedido(overdueOrder)
                .descripcionProducto("Organizador").cantidad(2).estadoProducto(EstadoProducto.IMPRIMIENDO).build();
        PedidoProducto prodDeliveredOrder = PedidoProducto.builder().id(102L).pedido(deliveredWithExcepcion)
                .descripcionProducto("Ya entregado").cantidad(1).estadoProducto(EstadoProducto.PENDIENTE_IMPRESION).build();
        PedidoProducto prodRealizado = PedidoProducto.builder().id(103L).pedido(overdueOrder)
                .descripcionProducto("Listo").cantidad(1).estadoProducto(EstadoProducto.REALIZADO).build();

        when(pedidoProductoRepository.findPendientesImpresion())
                .thenReturn(List.of(prodOverdue, prodDeliveredOrder, prodRealizado));
        when(pedidoRepository.findSaldosPendientes())
                .thenReturn(List.of(aCotizarOrder, overdueOrder, deliveredWithExcepcion, paidOrder, canceledOrder));

        List<PendienteImpresionResponse> pendientes = reporteService.pendientesImpresion();
        assertThat(pendientes).hasSize(1);
        assertThat(pendientes.get(0).numeroPedido()).isEqualTo(71);
        assertThat(pendientes.get(0).atrasado()).isTrue();
        assertThat(pendientes.get(0).estadoProducto()).isEqualTo(EstadoProducto.IMPRIMIENDO);

        List<SaldoPendienteResponse> saldos = reporteService.saldosPendientes();
        assertThat(saldos).hasSize(3);
        assertThat(saldos.get(0).numeroPedido()).isEqualTo(69);
        assertThat(saldos.get(0).excepcionEntrega()).isTrue();
        assertThat(saldos.get(0).saldoPendiente()).isEqualByComparingTo("18000");

        assertThat(saldos.get(1).numeroPedido()).isEqualTo(71);
        assertThat(saldos.get(1).saldoPendiente()).isEqualByComparingTo("10000");

        assertThat(saldos.get(2).numeroPedido()).isEqualTo(75);
        assertThat(saldos.get(2).aCotizar()).isTrue();
        assertThat(saldos.get(2).saldoPendiente()).isNull();
    }
}
