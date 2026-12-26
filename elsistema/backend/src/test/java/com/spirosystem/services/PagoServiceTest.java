package com.spirosystem.services;

import com.spirosystem.dto.PagoPedidoRequest;
import com.spirosystem.dto.PagoPedidoResponse;
import com.spirosystem.entities.Cliente;
import com.spirosystem.entities.PagoPedido;
import com.spirosystem.entities.Pedido;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.MedioPago;
import com.spirosystem.enums.TipoPago;
import com.spirosystem.exceptions.BadRequestException;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.repository.PagoPedidoRepository;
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
class PagoServiceTest {

    @Mock
    private PagoPedidoRepository pagoPedidoRepository;

    @Mock
    private PedidoRepository pedidoRepository;

    @InjectMocks
    private PagoService pagoService;

    private Pedido buildPedido(Long id, BigDecimal montoTotal, EstadoPedido estado) {
        return Pedido.builder()
                .id(id)
                .numeroPedido(100)
                .cliente(Cliente.builder().id(1L).apodo("Frida").build())
                .montoTotal(montoTotal)
                .montoSena(BigDecimal.ZERO)
                .montoPagado(BigDecimal.ZERO)
                .estado(estado)
                .build();
    }

    @Test
    void registrarSenaAutoCalculatesFechaEstimadaPlus14DaysAndUpdatesPedido() {
        Pedido pedido = buildPedido(10L, new BigDecimal("10000.00"), EstadoPedido.SOLICITADO);
        LocalDate fechaSena = LocalDate.of(2026, 12, 10);

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(pedido));
        when(pagoPedidoRepository.save(any(PagoPedido.class))).thenAnswer(inv -> {
            PagoPedido p = inv.getArgument(0);
            p.setId(1L);
            return p;
        });
        PagoPedido savedSena = PagoPedido.builder()
                .id(1L)
                .pedido(pedido)
                .tipo(TipoPago.SENA)
                .monto(new BigDecimal("5000.00"))
                .medioPago(MedioPago.EFECTIVO)
                .fechaPago(fechaSena)
                .build();
        when(pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(10L))
                .thenReturn(List.of(savedSena));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));

        PagoPedidoResponse response = pagoService.registrar(10L, new PagoPedidoRequest(
                TipoPago.SENA, new BigDecimal("5000.00"), MedioPago.EFECTIVO, fechaSena, "  Efectivo en mano  "
        ));

        assertThat(response.id()).isEqualTo(1L);
        assertThat(response.observacion()).isEqualTo("Efectivo en mano");
        assertThat(pedido.getMontoSena()).isEqualByComparingTo("5000.00");
        assertThat(pedido.getMontoPagado()).isEqualByComparingTo("5000.00");
        assertThat(pedido.getMedioPago()).isEqualTo(MedioPago.EFECTIVO);
        assertThat(pedido.getFechaSenado()).isEqualTo(fechaSena);
        assertThat(pedido.getFechaEstimada()).isEqualTo(LocalDate.of(2026, 12, 24));
        assertThat(pedido.getFechaSaldado()).isNull();
        assertThat(response.pedidoSaldoPendiente()).isEqualByComparingTo("5000.00");
    }

    @Test
    void registrarSaldoWithDifferentMedioSetsMixtoAndFechaSaldado() {
        Pedido pedido = buildPedido(10L, new BigDecimal("10000.00"), EstadoPedido.REALIZADO);
        LocalDate fechaSena = LocalDate.of(2026, 12, 1);
        LocalDate fechaSaldo = LocalDate.of(2026, 12, 12);
        pedido.setFechaSenado(fechaSena);
        pedido.setFechaEstimada(LocalDate.of(2026, 12, 15));

        PagoPedido sena = PagoPedido.builder()
                .id(1L).pedido(pedido).tipo(TipoPago.SENA)
                .monto(new BigDecimal("5000.00")).medioPago(MedioPago.EFECTIVO).fechaPago(fechaSena).build();
        PagoPedido saldo = PagoPedido.builder()
                .id(2L).pedido(pedido).tipo(TipoPago.SALDO)
                .monto(new BigDecimal("5000.00")).medioPago(MedioPago.TRANSFERENCIA).fechaPago(fechaSaldo).build();

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(pedido));
        when(pagoPedidoRepository.save(any(PagoPedido.class))).thenAnswer(inv -> {
            PagoPedido p = inv.getArgument(0);
            p.setId(2L);
            return p;
        });
        when(pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(10L))
                .thenReturn(List.of(sena, saldo));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));

        PagoPedidoResponse response = pagoService.registrar(10L, new PagoPedidoRequest(
                TipoPago.SALDO, new BigDecimal("5000.00"), MedioPago.TRANSFERENCIA, fechaSaldo, null
        ));

        assertThat(pedido.getMontoPagado()).isEqualByComparingTo("10000.00");
        assertThat(pedido.getMontoSena()).isEqualByComparingTo("5000.00");
        assertThat(pedido.getMedioPago()).isEqualTo(MedioPago.MIXTO);
        assertThat(pedido.getFechaSaldado()).isEqualTo(fechaSaldo);
        assertThat(response.pedidoMedioPago()).isEqualTo(MedioPago.MIXTO);
        assertThat(response.pedidoSaldoPendiente()).isEqualByComparingTo("0.00");
        assertThat(response.pedidoFechaSaldado()).isEqualTo(fechaSaldo);
    }

    @Test
    void registrarRejectsCanceledOrderAndMixtoIndividualPayment() {
        Pedido cancelado = buildPedido(11L, new BigDecimal("8000.00"), EstadoPedido.CANCELADO);
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(11L)).thenReturn(Optional.of(cancelado));

        assertThatThrownBy(() -> pagoService.registrar(11L, new PagoPedidoRequest(
                TipoPago.SENA, new BigDecimal("4000.00"), MedioPago.EFECTIVO, null, null
        ))).isInstanceOf(BadRequestException.class);

        Pedido activo = buildPedido(12L, new BigDecimal("8000.00"), EstadoPedido.SOLICITADO);
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(12L)).thenReturn(Optional.of(activo));

        assertThatThrownBy(() -> pagoService.registrar(12L, new PagoPedidoRequest(
                TipoPago.SENA, new BigDecimal("4000.00"), MedioPago.MIXTO, null, null
        ))).isInstanceOf(BadRequestException.class);
    }

    @Test
    void anularPerformsLogicalDeleteAndRecalculatesOrderClearingFechaSaldado() {
        Pedido pedido = buildPedido(10L, new BigDecimal("10000.00"), EstadoPedido.REALIZADO);
        pedido.setMontoSena(new BigDecimal("5000.00"));
        pedido.setMontoPagado(new BigDecimal("10000.00"));
        pedido.setMedioPago(MedioPago.MIXTO);
        pedido.setFechaSaldado(LocalDate.of(2026, 12, 12));

        PagoPedido sena = PagoPedido.builder()
                .id(1L).pedido(pedido).tipo(TipoPago.SENA)
                .monto(new BigDecimal("5000.00")).medioPago(MedioPago.EFECTIVO)
                .fechaPago(LocalDate.of(2026, 12, 1)).build();
        PagoPedido saldo = PagoPedido.builder()
                .id(2L).pedido(pedido).tipo(TipoPago.SALDO)
                .monto(new BigDecimal("5000.00")).medioPago(MedioPago.TRANSFERENCIA)
                .fechaPago(LocalDate.of(2026, 12, 12)).build();

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(pedido));
        when(pagoPedidoRepository.findByIdAndPedidoIdAndActivoTrue(2L, 10L)).thenReturn(Optional.of(saldo));
        when(pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(10L))
                .thenReturn(List.of(sena));

        pagoService.anular(10L, 2L);

        assertThat(saldo.isActivo()).isFalse();
        assertThat(saldo.getDeletedAt()).isNotNull();
        verify(pagoPedidoRepository).save(saldo);
        verify(pagoPedidoRepository, never()).delete(any());
        verify(pagoPedidoRepository, never()).deleteById(any());

        assertThat(pedido.getMontoPagado()).isEqualByComparingTo("5000.00");
        assertThat(pedido.getMontoSena()).isEqualByComparingTo("5000.00");
        assertThat(pedido.getMedioPago()).isEqualTo(MedioPago.EFECTIVO);
        assertThat(pedido.getFechaSaldado()).isNull();
        verify(pedidoRepository).save(pedido);
    }

    @Test
    void listarAndAnularThrowNotFoundWhenOrderOrPaymentMissing() {
        when(pedidoRepository.findByIdAndActivoTrue(999L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> pagoService.listar(999L))
                .isInstanceOf(ResourceNotFoundException.class);

        Pedido pedido = buildPedido(10L, new BigDecimal("5000.00"), EstadoPedido.SOLICITADO);
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(10L)).thenReturn(Optional.of(pedido));
        when(pagoPedidoRepository.findByIdAndPedidoIdAndActivoTrue(888L, 10L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> pagoService.anular(10L, 888L))
                .isInstanceOf(ResourceNotFoundException.class);
    }

    @Test
    void listarReturnsActivePaymentsInOrderWithOrderSummary() {
        Pedido pedido = buildPedido(10L, new BigDecimal("10000.00"), EstadoPedido.PENDIENTE_IMPRESION);
        pedido.setMontoPagado(new BigDecimal("5000.00"));
        pedido.setMedioPago(MedioPago.EFECTIVO);

        PagoPedido sena = PagoPedido.builder()
                .id(1L).pedido(pedido).tipo(TipoPago.SENA)
                .monto(new BigDecimal("5000.00")).medioPago(MedioPago.EFECTIVO)
                .fechaPago(LocalDate.of(2026, 12, 10)).build();

        when(pedidoRepository.findByIdAndActivoTrue(10L)).thenReturn(Optional.of(pedido));
        when(pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(10L))
                .thenReturn(List.of(sena));

        List<PagoPedidoResponse> result = pagoService.listar(10L);
        assertThat(result).hasSize(1);
        assertThat(result.get(0).monto()).isEqualByComparingTo("5000.00");
        assertThat(result.get(0).pedidoSaldoPendiente()).isEqualByComparingTo("5000.00");
        assertThat(result.get(0).pedidoMedioPago()).isEqualTo(MedioPago.EFECTIVO);
    }

    @Test
    void registrarHandlesOverpaymentAndQuotePendingOrderWithoutTotal() {
        Pedido conTotal = buildPedido(20L, new BigDecimal("10000.00"), EstadoPedido.PENDIENTE_IMPRESION);
        LocalDate fecha = LocalDate.of(2026, 12, 11);
        PagoPedido pagoExtra = PagoPedido.builder()
                .id(5L).pedido(conTotal).tipo(TipoPago.TOTAL)
                .monto(new BigDecimal("12000.00")).medioPago(MedioPago.TRANSFERENCIA).fechaPago(fecha).build();

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(20L)).thenReturn(Optional.of(conTotal));
        when(pagoPedidoRepository.save(any(PagoPedido.class))).thenReturn(pagoExtra);
        when(pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(20L))
                .thenReturn(List.of(pagoExtra));
        when(pedidoRepository.save(any(Pedido.class))).thenAnswer(inv -> inv.getArgument(0));

        PagoPedidoResponse overpayResp = pagoService.registrar(20L, new PagoPedidoRequest(
                TipoPago.TOTAL, new BigDecimal("12000.00"), MedioPago.TRANSFERENCIA, fecha, null
        ));
        assertThat(overpayResp.pedidoSaldoPendiente()).isEqualByComparingTo("0.00");
        assertThat(overpayResp.pedidoFechaSaldado()).isEqualTo(fecha);

        // Pedido en consulta (montoTotal == null)
        Pedido enConsulta = buildPedido(21L, null, EstadoPedido.SOLICITADO);
        PagoPedido senaConsulta = PagoPedido.builder()
                .id(6L).pedido(enConsulta).tipo(TipoPago.SENA)
                .monto(new BigDecimal("3000.00")).medioPago(MedioPago.EFECTIVO).fechaPago(fecha).build();

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(21L)).thenReturn(Optional.of(enConsulta));
        when(pagoPedidoRepository.save(any(PagoPedido.class))).thenReturn(senaConsulta);
        when(pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(21L))
                .thenReturn(List.of(senaConsulta));

        PagoPedidoResponse quoteResp = pagoService.registrar(21L, new PagoPedidoRequest(
                TipoPago.SENA, new BigDecimal("3000.00"), MedioPago.EFECTIVO, fecha, null
        ));
        assertThat(quoteResp.pedidoSaldoPendiente()).isNull();
        assertThat(quoteResp.pedidoFechaSaldado()).isNull();
    }

    @Test
    void anularRejectsCanceledOrderAndLastPaymentResetsMedioAndAutoFechaEstimada() {
        Pedido cancelado = buildPedido(30L, new BigDecimal("10000.00"), EstadoPedido.CANCELADO);
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(30L)).thenReturn(Optional.of(cancelado));

        assertThatThrownBy(() -> pagoService.anular(30L, 1L))
                .isInstanceOf(BadRequestException.class);

        LocalDate fechaSena = LocalDate.of(2026, 12, 10);
        Pedido pedido = buildPedido(31L, new BigDecimal("10000.00"), EstadoPedido.SOLICITADO);
        pedido.setFechaSenado(fechaSena);
        pedido.setFechaEstimada(fechaSena.plusDays(14));
        pedido.setMontoSena(new BigDecimal("5000.00"));
        pedido.setMontoPagado(new BigDecimal("5000.00"));
        pedido.setMedioPago(MedioPago.EFECTIVO);

        PagoPedido unicaSena = PagoPedido.builder()
                .id(11L).pedido(pedido).tipo(TipoPago.SENA)
                .monto(new BigDecimal("5000.00")).medioPago(MedioPago.EFECTIVO).fechaPago(fechaSena).build();

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(31L)).thenReturn(Optional.of(pedido));
        when(pagoPedidoRepository.findByIdAndPedidoIdAndActivoTrue(11L, 31L)).thenReturn(Optional.of(unicaSena));
        when(pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(31L))
                .thenReturn(List.of());

        pagoService.anular(31L, 11L);

        assertThat(pedido.getMontoPagado()).isEqualByComparingTo("0.00");
        assertThat(pedido.getMontoSena()).isEqualByComparingTo("0.00");
        assertThat(pedido.getFechaSenado()).isNull();
        assertThat(pedido.getMedioPago()).isNull();
        assertThat(pedido.getFechaEstimada()).isNull();
    }

    @Test
    void anularRejectsCreatingDebtOnEntregadoOrderWithoutExcepcionAndAllowsWithExcepcionOrOverpay() {
        Pedido entregadoSinExc = buildPedido(40L, new BigDecimal("10000.00"), EstadoPedido.ENTREGADO);
        entregadoSinExc.setMontoPagado(new BigDecimal("10000.00"));
        entregadoSinExc.setExcepcionEntrega(false);
        PagoPedido pagoEntregado = PagoPedido.builder()
                .id(41L).pedido(entregadoSinExc).tipo(TipoPago.TOTAL)
                .monto(new BigDecimal("10000.00")).medioPago(MedioPago.EFECTIVO)
                .fechaPago(LocalDate.of(2026, 12, 12)).build();

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(40L)).thenReturn(Optional.of(entregadoSinExc));
        when(pagoPedidoRepository.findByIdAndPedidoIdAndActivoTrue(41L, 40L)).thenReturn(Optional.of(pagoEntregado));
        when(pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(40L))
                .thenReturn(List.of(pagoEntregado));

        assertThatThrownBy(() -> pagoService.anular(40L, 41L))
                .isInstanceOf(BadRequestException.class);
        assertThat(pagoEntregado.isActivo()).isTrue();
        verify(pagoPedidoRepository, never()).save(pagoEntregado);

        // Con excepcionEntrega=true si permite anular
        entregadoSinExc.setExcepcionEntrega(true);
        when(pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(40L))
                .thenReturn(List.of());

        pagoService.anular(40L, 41L);
        assertThat(pagoEntregado.isActivo()).isFalse();
        assertThat(entregadoSinExc.getMontoPagado()).isEqualByComparingTo("0.00");

        // Sobrepago en pedido ENTREGADO sin excepcionEntrega permite anular excedente si sigue cubriendo montoTotal
        Pedido entregadoSobrepago = buildPedido(41L, new BigDecimal("10000.00"), EstadoPedido.ENTREGADO);
        entregadoSobrepago.setMontoPagado(new BigDecimal("12000.00"));
        entregadoSobrepago.setExcepcionEntrega(false);
        PagoPedido pagoBase = PagoPedido.builder()
                .id(42L).pedido(entregadoSobrepago).tipo(TipoPago.TOTAL)
                .monto(new BigDecimal("10000.00")).medioPago(MedioPago.EFECTIVO)
                .fechaPago(LocalDate.of(2026, 12, 12)).build();
        PagoPedido pagoExtra = PagoPedido.builder()
                .id(43L).pedido(entregadoSobrepago).tipo(TipoPago.SALDO)
                .monto(new BigDecimal("2000.00")).medioPago(MedioPago.EFECTIVO)
                .fechaPago(LocalDate.of(2026, 12, 13)).build();
        when(pedidoRepository.findByIdAndActivoTrueForUpdate(41L)).thenReturn(Optional.of(entregadoSobrepago));
        when(pagoPedidoRepository.findByIdAndPedidoIdAndActivoTrue(43L, 41L)).thenReturn(Optional.of(pagoExtra));
        when(pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(41L))
                .thenReturn(List.of(pagoBase, pagoExtra), List.of(pagoBase));

        pagoService.anular(41L, 43L);
        assertThat(pagoExtra.isActivo()).isFalse();
        assertThat(entregadoSobrepago.getMontoPagado()).isEqualByComparingTo("10000.00");
    }

    @Test
    void anularRejectsDroppingBelow50PercentInProductionWithoutExcepcionSena() {
        Pedido enProduccion = buildPedido(50L, new BigDecimal("10000.00"), EstadoPedido.PENDIENTE_IMPRESION);
        enProduccion.setMontoPagado(new BigDecimal("5000.00"));
        enProduccion.setExcepcionSena(false);
        PagoPedido sena = PagoPedido.builder()
                .id(51L).pedido(enProduccion).tipo(TipoPago.SENA)
                .monto(new BigDecimal("5000.00")).medioPago(MedioPago.TRANSFERENCIA)
                .fechaPago(LocalDate.of(2026, 12, 10)).build();

        when(pedidoRepository.findByIdAndActivoTrueForUpdate(50L)).thenReturn(Optional.of(enProduccion));
        when(pagoPedidoRepository.findByIdAndPedidoIdAndActivoTrue(51L, 50L)).thenReturn(Optional.of(sena));
        when(pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(50L))
                .thenReturn(List.of(sena));

        assertThatThrownBy(() -> pagoService.anular(50L, 51L))
                .isInstanceOf(BadRequestException.class);
        assertThat(sena.isActivo()).isTrue();

        enProduccion.setExcepcionSena(true);
        pagoService.anular(50L, 51L);
        assertThat(sena.isActivo()).isFalse();
        assertThat(enProduccion.getMontoPagado()).isEqualByComparingTo("0.00");
    }
}
