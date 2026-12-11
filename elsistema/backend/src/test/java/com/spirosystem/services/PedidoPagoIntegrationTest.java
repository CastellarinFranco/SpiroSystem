package com.spirosystem.services;

import com.spirosystem.dto.ModeloRequest;
import com.spirosystem.dto.ModeloResponse;
import com.spirosystem.dto.PagoPedidoRequest;
import com.spirosystem.dto.PagoPedidoResponse;
import com.spirosystem.dto.PedidoProductoRequest;
import com.spirosystem.dto.PedidoRequest;
import com.spirosystem.dto.PedidoResponse;
import com.spirosystem.entities.Cliente;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.MedioPago;
import com.spirosystem.enums.TipoPago;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.repository.ClienteRepository;
import com.spirosystem.repository.PagoPedidoRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class PedidoPagoIntegrationTest {

    @Autowired
    private PedidoService pedidoService;

    @Autowired
    private PagoService pagoService;

    @Autowired
    private ModeloService modeloService;

    @Autowired
    private ClienteRepository clienteRepository;

    @Autowired
    private PagoPedidoRepository pagoPedidoRepository;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void fullOrderPaymentUpdateAndSoftDeleteCascadeFlowMaintainsConsistency() {
        Cliente cliente = clienteRepository.saveAndFlush(Cliente.builder()
                .nombreCompleto("Camila Integracion")
                .apodo("Cami")
                .build());

        LocalDate fechaSena = LocalDate.of(2026, 12, 10);

        // 1. Alta de pedido de 10000 con sena inicial de 5000 en EFECTIVO
        PedidoResponse created = pedidoService.crear(new PedidoRequest(
                null,
                cliente.getId(),
                fechaSena,
                fechaSena,
                null,
                new BigDecimal("5000.00"),
                null,
                null,
                MedioPago.EFECTIVO,
                EstadoPedido.PENDIENTE_IMPRESION,
                null,
                null,
                null,
                null,
                "Pedido con sena inicial",
                List.of(new PedidoProductoRequest(
                        null, null, "Dragon articulado", 1, new BigDecimal("10000.00"), null, null
                ))
        ));

        Long pedidoId = created.id();
        Long productoId = created.productos().get(0).id();
        LocalDate fechaEstimadaInicial = created.fechaEstimada();
        assertThat(fechaEstimadaInicial).isEqualTo(fechaSena.plusDays(14));

        // 2. PagoService.listar refleja la sena creada en pagos_pedido
        List<PagoPedidoResponse> pagosTrasAlta = pagoService.listar(pedidoId);
        assertThat(pagosTrasAlta).hasSize(1);
        assertThat(pagosTrasAlta.get(0).tipo()).isEqualTo(TipoPago.SENA);
        assertThat(pagosTrasAlta.get(0).monto()).isEqualByComparingTo("5000.00");
        assertThat(pagosTrasAlta.get(0).medioPago()).isEqualTo(MedioPago.EFECTIVO);

        // 3. Registrar saldo de 5000 en TRANSFERENCIA -> medio MIXTO y fechaSaldado poblada
        LocalDate fechaSaldo = LocalDate.of(2026, 12, 12);
        PagoPedidoResponse saldoResp = pagoService.registrar(pedidoId, new PagoPedidoRequest(
                TipoPago.SALDO,
                new BigDecimal("5000.00"),
                MedioPago.TRANSFERENCIA,
                fechaSaldo,
                "Saldo por transferencia"
        ));
        assertThat(saldoResp.pedidoMontoPagado()).isEqualByComparingTo("10000.00");
        assertThat(saldoResp.pedidoMedioPago()).isEqualTo(MedioPago.MIXTO);
        assertThat(saldoResp.pedidoFechaSaldado()).isEqualTo(fechaSaldo);
        assertThat(saldoResp.pedidoSaldoPendiente()).isEqualByComparingTo("0.00");

        PedidoResponse trasSaldo = pedidoService.obtenerPorId(pedidoId);
        assertThat(trasSaldo.montoSena()).isEqualByComparingTo("5000.00");
        assertThat(trasSaldo.montoPagado()).isEqualByComparingTo("10000.00");
        assertThat(trasSaldo.medioPago()).isEqualTo(MedioPago.MIXTO);
        assertThat(trasSaldo.fechaSaldado()).isEqualTo(fechaSaldo);
        assertThat(trasSaldo.saldoPendiente()).isEqualByComparingTo("0.00");

        // 4. Editar pedido agregando producto (total sube a 15000) omitiendo campos financieros y fechaEstimada
        PedidoResponse updated = pedidoService.actualizar(pedidoId, new PedidoRequest(
                null,
                cliente.getId(),
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                "Agregado producto extra",
                List.of(
                        new PedidoProductoRequest(
                                productoId, null, "Dragon articulado", 1, new BigDecimal("10000.00"), null, null
                        ),
                        new PedidoProductoRequest(
                                null, null, "Base extra", 1, new BigDecimal("5000.00"), null, null
                        )
                )
        ));

        assertThat(updated.montoTotal()).isEqualByComparingTo("15000.00");
        assertThat(updated.montoSena()).isEqualByComparingTo("5000.00");
        assertThat(updated.montoPagado()).isEqualByComparingTo("10000.00");
        assertThat(updated.medioPago()).isEqualTo(MedioPago.MIXTO);
        assertThat(updated.fechaEstimada()).isEqualTo(fechaEstimadaInicial);
        assertThat(updated.fechaSaldado()).isNull();
        assertThat(updated.saldoPendiente()).isEqualByComparingTo("5000.00");

        // 5. Baja logica en cascada al eliminar el pedido
        pedidoService.eliminar(pedidoId);
        entityManager.flush();

        assertThat(pagoPedidoRepository.findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(pedidoId))
                .isEmpty();

        List<Map<String, Object>> rows = jdbcTemplate.queryForList(
                "SELECT activo, deleted_at FROM pagos_pedido WHERE pedido_id = ?",
                pedidoId
        );
        assertThat(rows).hasSize(2);
        assertThat(rows).allSatisfy(row -> {
            assertThat(row.get("activo")).isEqualTo(false);
            assertThat(row.get("deleted_at")).isNotNull();
        });
    }

    @Test
    void actualizarPreservesSoftDeletedModeloAndAnularLastPagoRecalculatesWithLock() {
        Cliente cliente = clienteRepository.saveAndFlush(Cliente.builder()
                .apodo("Lucas")
                .build());
        ModeloResponse modelo = modeloService.crear(new ModeloRequest(
                "Mate Pikachu", "Mates", null, null, null, null
        ));

        LocalDate fechaSena = LocalDate.of(2026, 12, 10);
        PedidoResponse pedido = pedidoService.crear(new PedidoRequest(
                null,
                cliente.getId(),
                fechaSena,
                null,
                null,
                null,
                null,
                null,
                null,
                EstadoPedido.SOLICITADO,
                null,
                null,
                null,
                null,
                null,
                List.of(new PedidoProductoRequest(
                        null, modelo.id(), "Mate Pikachu", 1, new BigDecimal("10000.00"), null, null
                ))
        ));

        Long pedidoId = pedido.id();
        Long productoId = pedido.productos().get(0).id();

        // Dar de baja el modelo del catalogo despues de crear el pedido
        modeloService.eliminar(modelo.id());

        // Editar el pedido conservando ese modeloId en el item existente funciona; en item nuevo falla 404
        PedidoResponse edited = pedidoService.actualizar(pedidoId, new PedidoRequest(
                null,
                cliente.getId(),
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                null,
                "Modelo archivado preservado",
                List.of(new PedidoProductoRequest(
                        productoId, modelo.id(), "Mate Pikachu editado", 1, new BigDecimal("11000.00"), null, null
                ))
        ));
        assertThat(edited.productos().get(0).modeloId()).isEqualTo(modelo.id());
        assertThat(edited.montoTotal()).isEqualByComparingTo("11000.00");

        assertThatThrownBy(() -> pedidoService.actualizar(pedidoId, new PedidoRequest(
                null, cliente.getId(), null, null, null, null, null, null, null, null,
                null, null, null, null, null,
                List.of(
                        new PedidoProductoRequest(productoId, modelo.id(), "Mate Pikachu", 1, new BigDecimal("11000.00"), null, null),
                        new PedidoProductoRequest(null, modelo.id(), "Nuevo", 1, new BigDecimal("5000.00"), null, null)
                )
        ))).isInstanceOf(ResourceNotFoundException.class);

        // Registrar sena + anular ultimo pago activo contra BD real (con lock pesimista)
        PagoPedidoResponse sena = pagoService.registrar(pedidoId, new PagoPedidoRequest(
                TipoPago.SENA, new BigDecimal("5500.00"), MedioPago.EFECTIVO, fechaSena, null
        ));
        assertThat(pedidoService.obtenerPorId(pedidoId).fechaEstimada()).isEqualTo(fechaSena.plusDays(14));

        pagoService.anular(pedidoId, sena.id());
        PedidoResponse trasAnular = pedidoService.obtenerPorId(pedidoId);
        assertThat(trasAnular.montoPagado()).isEqualByComparingTo("0.00");
        assertThat(trasAnular.montoSena()).isEqualByComparingTo("0.00");
        assertThat(trasAnular.fechaSenado()).isNull();
        assertThat(trasAnular.medioPago()).isNull();
        assertThat(trasAnular.fechaEstimada()).isNull();
    }
}
