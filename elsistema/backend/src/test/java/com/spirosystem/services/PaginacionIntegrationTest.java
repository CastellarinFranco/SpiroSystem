package com.spirosystem.services;

import com.spirosystem.dto.ClienteRequest;
import com.spirosystem.dto.ClienteResponse;
import com.spirosystem.dto.ClienteResumenResponse;
import com.spirosystem.dto.PageResponse;
import com.spirosystem.dto.PedidoContadoresResponse;
import com.spirosystem.dto.PedidoProductoRequest;
import com.spirosystem.dto.PedidoRequest;
import com.spirosystem.dto.PedidoResponse;
import com.spirosystem.dto.PedidoResumenResponse;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.MedioPago;
import com.spirosystem.exceptions.BadRequestException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class PaginacionIntegrationTest {

    @Autowired
    private ClienteService clienteService;

    @Autowired
    private PedidoService pedidoService;

    @Test
    void clientePaginacionRealFiltraYOrdenaEnSql() {
        for (int i = 1; i <= 15; i++) {
            String wa = i % 2 == 0 ? "351000" + String.format("%04d", i) : null;
            String ig = i % 3 == 0 ? "@pagcli" + i : null;
            clienteService.crear(new ClienteRequest(
                    "PagCli " + String.format("%02d", i),
                    "Apodo " + i,
                    wa,
                    ig,
                    null
            ));
        }

        PageResponse<ClienteResumenResponse> page0 = clienteService.listarPaginado(0, 10, "PagCli", null, null, null, "az");
        assertThat(page0.content()).hasSize(10);
        assertThat(page0.totalElements()).isEqualTo(15);
        assertThat(page0.totalPages()).isEqualTo(2);
        assertThat(page0.first()).isTrue();
        assertThat(page0.last()).isFalse();
        assertThat(page0.content().get(0).nombreCompleto()).isEqualTo("PagCli 01");

        PageResponse<ClienteResumenResponse> page1 = clienteService.listarPaginado(1, 10, "PagCli", null, null, null, "az");
        assertThat(page1.content()).hasSize(5);
        assertThat(page1.first()).isFalse();
        assertThat(page1.last()).isTrue();
        assertThat(page1.content().get(0).nombreCompleto()).isEqualTo("PagCli 11");

        // Filtro canal='ambos' (multiplos de 6: 06 y 12) orden Z-A
        PageResponse<ClienteResumenResponse> ambos = clienteService.listarPaginado(0, 10, "PagCli", null, null, "ambos", "za");
        assertThat(ambos.totalElements()).isEqualTo(2);
        assertThat(ambos.content().get(0).nombreCompleto()).isEqualTo("PagCli 12");
        assertThat(ambos.content().get(1).nombreCompleto()).isEqualTo("PagCli 06");
    }

    @Test
    void pedidoPaginacionRealYContadoresFiltranEnSql() {
        PedidoContadoresResponse baselineContadores = pedidoService.obtenerContadores();
        ClienteResponse cliente = clienteService.crear(new ClienteRequest(
                "Cliente Paginacion", null, null, null, null
        ));
        LocalDate hoy = LocalDate.now();

        for (int i = 1; i <= 15; i++) {
            EstadoPedido estado;
            BigDecimal montoPagado = null;
            MedioPago medioPago = null;
            LocalDate fechaEstimada = hoy.plusDays(14);
            if (i <= 3) {
                estado = EstadoPedido.SOLICITADO;
                fechaEstimada = null;
            } else if (i <= 7) {
                estado = EstadoPedido.PENDIENTE_IMPRESION;
                montoPagado = new BigDecimal("5000.00");
                medioPago = MedioPago.TRANSFERENCIA;
            } else if (i <= 12) {
                estado = EstadoPedido.ENTREGADO;
                montoPagado = new BigDecimal("10000.00");
                medioPago = MedioPago.EFECTIVO;
            } else {
                estado = EstadoPedido.PENDIENTE_IMPRESION;
                montoPagado = new BigDecimal("5000.00");
                medioPago = MedioPago.TRANSFERENCIA;
                fechaEstimada = hoy.minusDays(2); // atrasado
            }

            pedidoService.crear(new PedidoRequest(
                    null,
                    cliente.id(),
                    hoy.minusDays(15L - i),
                    montoPagado != null ? hoy.minusDays(15L - i) : null,
                    fechaEstimada,
                    montoPagado != null && estado != EstadoPedido.ENTREGADO ? montoPagado : null,
                    montoPagado,
                    new BigDecimal("10000.00"),
                    medioPago,
                    estado,
                    true,
                    true,
                    false,
                    null,
                    null,
                    List.of(new PedidoProductoRequest(
                            null, null, "Producto Especial " + i, 1, new BigDecimal("10000.00"), null, null
                    ))
            ));
        }

        PageResponse<PedidoResumenResponse> page0 = pedidoService.listarPaginado(0, 10, null, cliente.id(), null, null, null, null, "fecha_desc");
        assertThat(page0.content()).hasSize(10);
        assertThat(page0.totalElements()).isEqualTo(15);
        assertThat(page0.totalPages()).isEqualTo(2);
        assertThat(page0.first()).isTrue();
        assertThat(page0.last()).isFalse();
        assertThat(page0.content().get(0).numeroPedido()).isGreaterThan(page0.content().get(9).numeroPedido());

        PageResponse<PedidoResumenResponse> page1 = pedidoService.listarPaginado(1, 10, null, cliente.id(), null, null, null, null, "fecha_desc");
        assertThat(page1.content()).hasSize(5);
        assertThat(page1.first()).isFalse();
        assertThat(page1.last()).isTrue();

        // Buscar por descripcion de producto
        PageResponse<PedidoResumenResponse> byProd = pedidoService.listarPaginado(0, 10, null, cliente.id(), "Especial 14", null, null, null, "fecha_desc");
        assertThat(byProd.totalElements()).isEqualTo(1);

        // Filtrar saldo=saldado + medio=EFECTIVO (i=8..12 => 5 pedidos)
        PageResponse<PedidoResumenResponse> saldados = pedidoService.listarPaginado(0, 10, null, cliente.id(), null, null, "saldado", MedioPago.EFECTIVO, "fecha_desc");
        assertThat(saldados.totalElements()).isEqualTo(5);

        // Contadores agregados (delta sobre baseline)
        PedidoContadoresResponse contadores = pedidoService.obtenerContadores();
        assertThat(contadores.todos() - baselineContadores.todos()).isEqualTo(15);
        assertThat(contadores.enConsulta() - baselineContadores.enConsulta()).isEqualTo(3);
        assertThat(contadores.porImprimir() - baselineContadores.porImprimir()).isEqualTo(7);
        assertThat(contadores.saldoPendiente() - baselineContadores.saldoPendiente()).isEqualTo(10);
        assertThat(contadores.atrasados() - baselineContadores.atrasados()).isEqualTo(3);
    }

    @Test
    void pedidoPaginacionOrdenaPorFechaMontoYEstadoAgrupado() {
        ClienteResponse cliente = clienteService.crear(new ClienteRequest(
                "Cliente Orden", null, null, null, null
        ));
        LocalDate hoy = LocalDate.now();

        PedidoResponse pCancelado = pedidoService.crear(new PedidoRequest(
                null, cliente.id(), hoy.minusDays(4), null, hoy.plusDays(20),
                null, null, new BigDecimal("5000.00"), null, EstadoPedido.CANCELADO,
                true, true, false, null, null,
                List.of(new PedidoProductoRequest(null, null, "Item 1", 1, new BigDecimal("5000.00"), null, null))
        ));
        PedidoResponse pEntregado = pedidoService.crear(new PedidoRequest(
                null, cliente.id(), hoy.minusDays(1), hoy.minusDays(1), hoy.plusDays(3),
                null, new BigDecimal("25000.00"), new BigDecimal("25000.00"), MedioPago.EFECTIVO, EstadoPedido.ENTREGADO,
                true, true, true, null, null,
                List.of(new PedidoProductoRequest(null, null, "Item 2", 1, new BigDecimal("25000.00"), null, null))
        ));
        PedidoResponse pRealizado = pedidoService.crear(new PedidoRequest(
                null, cliente.id(), hoy.minusDays(3), hoy.minusDays(3), hoy.plusDays(8),
                new BigDecimal("6000.00"), new BigDecimal("6000.00"), new BigDecimal("12000.00"), MedioPago.TRANSFERENCIA, EstadoPedido.REALIZADO,
                true, true, false, null, null,
                List.of(new PedidoProductoRequest(null, null, "Item 3", 1, new BigDecimal("12000.00"), null, null))
        ));
        PedidoResponse pPendiente = pedidoService.crear(new PedidoRequest(
                null, cliente.id(), hoy, hoy, hoy.plusDays(1),
                new BigDecimal("4000.00"), new BigDecimal("4000.00"), new BigDecimal("8000.00"), MedioPago.EFECTIVO, EstadoPedido.PENDIENTE_IMPRESION,
                true, true, false, null, null,
                List.of(new PedidoProductoRequest(null, null, "Item 4", 1, new BigDecimal("8000.00"), null, null))
        ));
        PedidoResponse pSolicitadoACotizar = pedidoService.crear(new PedidoRequest(
                null, cliente.id(), hoy.minusDays(2), null, null,
                null, null, null, null, EstadoPedido.SOLICITADO,
                true, true, false, null, null,
                List.of(new PedidoProductoRequest(null, null, "Item 5", 1, null, null, null))
        ));

        assertThat(pedidoService.listarPaginado(0, 10, null, cliente.id(), null, null, null, null, "fecha_desc").content())
                .extracting(PedidoResumenResponse::id)
                .containsExactly(pPendiente.id(), pEntregado.id(), pSolicitadoACotizar.id(), pRealizado.id(), pCancelado.id());

        assertThat(pedidoService.listarPaginado(0, 10, null, cliente.id(), null, null, null, null, "fecha_asc").content())
                .extracting(PedidoResumenResponse::id)
                .containsExactly(pCancelado.id(), pRealizado.id(), pSolicitadoACotizar.id(), pEntregado.id(), pPendiente.id());

        assertThat(pedidoService.listarPaginado(0, 10, null, cliente.id(), null, null, null, null, "entrega_asc").content())
                .extracting(PedidoResumenResponse::id)
                .containsExactly(pPendiente.id(), pEntregado.id(), pRealizado.id(), pCancelado.id(), pSolicitadoACotizar.id());

        assertThat(pedidoService.listarPaginado(0, 10, null, cliente.id(), null, null, null, null, "monto_desc").content())
                .extracting(PedidoResumenResponse::id)
                .containsExactly(pEntregado.id(), pRealizado.id(), pPendiente.id(), pCancelado.id(), pSolicitadoACotizar.id());

        assertThat(pedidoService.listarPaginado(0, 10, null, cliente.id(), null, null, null, null, "monto_asc").content())
                .extracting(PedidoResumenResponse::id)
                .containsExactly(pCancelado.id(), pPendiente.id(), pRealizado.id(), pEntregado.id(), pSolicitadoACotizar.id());

        assertThat(pedidoService.listarPaginado(0, 10, null, cliente.id(), null, null, null, null, "estado").content())
                .extracting(PedidoResumenResponse::estado)
                .containsExactly(
                        EstadoPedido.SOLICITADO,
                        EstadoPedido.PENDIENTE_IMPRESION,
                        EstadoPedido.REALIZADO,
                        EstadoPedido.ENTREGADO,
                        EstadoPedido.CANCELADO
                );

        assertThatThrownBy(() -> pedidoService.listarPaginado(0, 10, null, cliente.id(), null, null, null, null, "invalido"))
                .isInstanceOf(BadRequestException.class);
    }
}
