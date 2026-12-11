package com.spirosystem.repository;

import com.spirosystem.entities.Cliente;
import com.spirosystem.entities.PagoPedido;
import com.spirosystem.entities.Pedido;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.MedioPago;
import com.spirosystem.enums.TipoPago;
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
class PagoPedidoRepositoryTest {

    @Autowired
    private PagoPedidoRepository pagoPedidoRepository;

    @Autowired
    private PedidoRepository pedidoRepository;

    @Autowired
    private ClienteRepository clienteRepository;

    @Test
    void listsOnlyActivePaymentsOrderedByFechaAndIdAndScopedToPedido() {
        Cliente cliente = clienteRepository.saveAndFlush(Cliente.builder()
                .apodo("ClientePagos")
                .build());
        int next = pedidoRepository.findMaxNumeroPedido() + 1;
        Pedido pedido = pedidoRepository.saveAndFlush(Pedido.builder()
                .numeroPedido(next)
                .cliente(cliente)
                .montoTotal(new BigDecimal("10000.00"))
                .estado(EstadoPedido.SOLICITADO)
                .build());

        PagoPedido sena = pagoPedidoRepository.saveAndFlush(PagoPedido.builder()
                .pedido(pedido)
                .tipo(TipoPago.SENA)
                .monto(new BigDecimal("5000.00"))
                .medioPago(MedioPago.EFECTIVO)
                .fechaPago(LocalDate.of(2026, 12, 1))
                .observacion("Sena en efectivo")
                .build());

        PagoPedido saldo = pagoPedidoRepository.saveAndFlush(PagoPedido.builder()
                .pedido(pedido)
                .tipo(TipoPago.SALDO)
                .monto(new BigDecimal("5000.00"))
                .medioPago(MedioPago.TRANSFERENCIA)
                .fechaPago(LocalDate.of(2026, 12, 10))
                .build());

        PagoPedido anulado = PagoPedido.builder()
                .pedido(pedido)
                .tipo(TipoPago.PARCIAL)
                .monto(new BigDecimal("1000.00"))
                .medioPago(MedioPago.EFECTIVO)
                .fechaPago(LocalDate.of(2026, 12, 5))
                .build();
        anulado.markDeleted();
        pagoPedidoRepository.saveAndFlush(anulado);

        List<PagoPedido> activos = pagoPedidoRepository
                .findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(pedido.getId());

        assertThat(activos)
                .extracting(PagoPedido::getId)
                .containsExactly(sena.getId(), saldo.getId());
        assertThat(pagoPedidoRepository.findByIdAndPedidoIdAndActivoTrue(sena.getId(), pedido.getId()))
                .isPresent();
        assertThat(pagoPedidoRepository.findByIdAndPedidoIdAndActivoTrue(anulado.getId(), pedido.getId()))
                .isEmpty();
    }
}
