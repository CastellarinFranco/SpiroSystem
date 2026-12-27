package com.spirosystem.repository;

import com.spirosystem.entities.Cliente;
import com.spirosystem.entities.Modelo;
import com.spirosystem.entities.Pedido;
import com.spirosystem.entities.PedidoProducto;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.EstadoProducto;
import com.spirosystem.enums.MedioPago;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class PedidoRepositoryTest {

    @Autowired
    private PedidoRepository pedidoRepository;

    @Autowired
    private PedidoProductoRepository pedidoProductoRepository;

    @Autowired
    private ClienteRepository clienteRepository;

    @Autowired
    private ModeloRepository modeloRepository;

    @Test
    void persistsMultiProductQuotePendingOrderAndComputesNextOrderNumber() {
        Cliente cliente = clienteRepository.saveAndFlush(Cliente.builder()
                .nombreCompleto("Sofia Mendez")
                .apodo("Sofi")
                .build());
        Modelo dragon = modeloRepository.saveAndFlush(Modelo.builder()
                .nombre("Dragon Articulado")
                .categoria("Decoracion")
                .build());

        int baseMax = pedidoRepository.findMaxNumeroPedido();
        int numero = baseMax + 1;

        Pedido pedido = Pedido.builder()
                .numeroPedido(numero)
                .cliente(cliente)
                .fechaSolicitado(LocalDate.of(2026, 12, 10))
                .montoSena(BigDecimal.ZERO)
                .montoPagado(BigDecimal.ZERO)
                .montoTotal(null)
                .estado(EstadoPedido.SOLICITADO)
                .build();

        pedido.agregarProducto(PedidoProducto.builder()
                .modelo(dragon)
                .descripcionProducto("Dragon grande dorado")
                .cantidad(1)
                .precioUnitario(null)
                .estadoProducto(EstadoProducto.SOLICITADO)
                .build());

        pedido.agregarProducto(PedidoProducto.builder()
                .modelo(null)
                .descripcionProducto("Llavero personalizado")
                .cantidad(2)
                .precioUnitario(new BigDecimal("2500.00"))
                .estadoProducto(EstadoProducto.SOLICITADO)
                .build());

        Pedido saved = pedidoRepository.saveAndFlush(pedido);

        assertThat(saved.getId()).isNotNull();
        assertThat(saved.getMontoTotal()).isNull();
        assertThat(saved.getProductos()).hasSize(2);
        assertThat(pedidoRepository.findMaxNumeroPedido()).isEqualTo(numero);
        assertThat(pedidoRepository.existsByNumeroPedido(numero)).isTrue();
        assertThat(pedidoRepository.findByIdAndActivoTrue(saved.getId())).isPresent();

        Long firstItemId = saved.getProductos().get(0).getId();
        assertThat(pedidoProductoRepository.findByIdAndPedidoIdAndActivoTrue(firstItemId, saved.getId()))
                .isPresent();
    }

    @Test
    void activeQueriesExcludeSoftDeletedAndSupportOperationalFilters() {
        Cliente cliente = clienteRepository.saveAndFlush(Cliente.builder()
                .apodo("ClienteFiltros")
                .build());

        int next = pedidoRepository.findMaxNumeroPedido() + 1;
        LocalDate hoy = LocalDate.now();

        Pedido consulta = pedidoRepository.saveAndFlush(Pedido.builder()
                .numeroPedido(next)
                .cliente(cliente)
                .fechaSolicitado(hoy)
                .estado(EstadoPedido.SOLICITADO)
                .build());

        Pedido atrasado = pedidoRepository.saveAndFlush(Pedido.builder()
                .numeroPedido(next + 1)
                .cliente(cliente)
                .fechaSolicitado(hoy.minusDays(20))
                .fechaSenado(hoy.minusDays(20))
                .fechaEstimada(hoy.minusDays(2))
                .montoSena(new BigDecimal("5000.00"))
                .montoPagado(new BigDecimal("5000.00"))
                .montoTotal(new BigDecimal("10000.00"))
                .medioPago(MedioPago.TRANSFERENCIA)
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build());

        Pedido semana = pedidoRepository.saveAndFlush(Pedido.builder()
                .numeroPedido(next + 2)
                .cliente(cliente)
                .fechaSolicitado(hoy.minusDays(10))
                .fechaSenado(hoy.minusDays(10))
                .fechaEstimada(hoy.plusDays(4))
                .montoSena(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("10000.00"))
                .montoTotal(new BigDecimal("10000.00"))
                .medioPago(MedioPago.EFECTIVO)
                .estado(EstadoPedido.REALIZADO)
                .build());

        Pedido eliminado = Pedido.builder()
                .numeroPedido(next + 3)
                .cliente(cliente)
                .fechaSolicitado(hoy)
                .estado(EstadoPedido.CANCELADO)
                .build();
        eliminado.markDeleted();
        pedidoRepository.saveAndFlush(eliminado);

        List<Pedido> activos = pedidoRepository.findAllActivosOrderByFechaAndNumero();
        assertThat(activos)
                .extracting(Pedido::getId)
                .contains(consulta.getId(), atrasado.getId(), semana.getId())
                .doesNotContain(eliminado.getId());

        assertThat(pedidoRepository.findByIdAndActivoTrue(eliminado.getId())).isEmpty();

        // Filtro saldo=con_saldo y saldo=saldado excluyen pedidos CANCELADO
        Pedido canceladoConSaldo = pedidoRepository.saveAndFlush(Pedido.builder()
                .numeroPedido(next + 4)
                .cliente(cliente)
                .fechaSolicitado(hoy)
                .montoTotal(new BigDecimal("5000.00"))
                .montoPagado(BigDecimal.ZERO)
                .estado(EstadoPedido.CANCELADO)
                .build());
        var conSaldoIds = pedidoRepository.findIdsActivosPaginados(
                null, cliente.getId(), null, "con_saldo", "", "", "fecha_desc",
                hoy, hoy.plusDays(7), org.springframework.data.domain.PageRequest.of(0, 20)
        ).getContent();
        assertThat(conSaldoIds).doesNotContain(canceladoConSaldo.getId());
    }

    @Test
    void reporteQueriesFilterAtDatabaseLevel() {
        Cliente activo = clienteRepository.saveAndFlush(Cliente.builder().apodo("CliReporteActivo").build());
        Cliente inactivo = Cliente.builder().apodo("CliReporteBaja").build();
        inactivo.markDeleted();
        inactivo = clienteRepository.saveAndFlush(inactivo);

        int base = pedidoRepository.findMaxNumeroPedido() + 1;
        LocalDate hoy = LocalDate.now();

        Pedido enRangoConSaldo = pedidoRepository.saveAndFlush(Pedido.builder()
                .numeroPedido(base)
                .cliente(activo)
                .fechaSolicitado(hoy)
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("5000.00"))
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build());

        Pedido fueraDeRangoSaldado = pedidoRepository.saveAndFlush(Pedido.builder()
                .numeroPedido(base + 1)
                .cliente(activo)
                .fechaSolicitado(hoy.minusDays(60))
                .montoTotal(new BigDecimal("10000.00"))
                .montoPagado(new BigDecimal("10000.00"))
                .estado(EstadoPedido.ENTREGADO)
                .build());

        Pedido cancelado = pedidoRepository.saveAndFlush(Pedido.builder()
                .numeroPedido(base + 2)
                .cliente(activo)
                .fechaSolicitado(hoy)
                .montoTotal(new BigDecimal("8000.00"))
                .montoPagado(BigDecimal.ZERO)
                .estado(EstadoPedido.CANCELADO)
                .build());

        Pedido clienteInactivo = pedidoRepository.saveAndFlush(Pedido.builder()
                .numeroPedido(base + 3)
                .cliente(inactivo)
                .fechaSolicitado(hoy)
                .montoTotal(new BigDecimal("8000.00"))
                .montoPagado(BigDecimal.ZERO)
                .estado(EstadoPedido.SOLICITADO)
                .build());

        List<Pedido> frecuentes = pedidoRepository.findActivosParaClientesFrecuentes(hoy.minusDays(7), hoy);
        assertThat(frecuentes)
                .extracting(Pedido::getId)
                .contains(enRangoConSaldo.getId())
                .doesNotContain(fueraDeRangoSaldado.getId(), cancelado.getId(), clienteInactivo.getId());

        List<Pedido> saldos = pedidoRepository.findSaldosPendientes();
        assertThat(saldos)
                .extracting(Pedido::getId)
                .contains(enRangoConSaldo.getId())
                .doesNotContain(fueraDeRangoSaldado.getId(), cancelado.getId());
    }
}
