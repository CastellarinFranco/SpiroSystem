package com.spirosystem.services;

import com.spirosystem.dto.ActualizarTrabajoImpresionRequest;
import com.spirosystem.dto.BitacoraModeloEntryResponse;
import com.spirosystem.dto.ModeloRequest;
import com.spirosystem.dto.ModeloResponse;
import com.spirosystem.dto.PedidoProductoRequest;
import com.spirosystem.dto.PedidoRequest;
import com.spirosystem.dto.PedidoResponse;
import com.spirosystem.dto.TrabajoImpresionRequest;
import com.spirosystem.dto.TrabajoImpresionResponse;
import com.spirosystem.entities.Cliente;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.EstadoProducto;
import com.spirosystem.enums.EstadoTrabajo;
import com.spirosystem.enums.MedioPago;
import com.spirosystem.enums.ResultadoBitacora;
import com.spirosystem.repository.ClienteRepository;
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

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class TrabajoImpresionIntegrationTest {

    @Autowired
    private TrabajoImpresionService trabajoImpresionService;

    @Autowired
    private PedidoService pedidoService;

    @Autowired
    private ModeloService modeloService;

    @Autowired
    private ClienteRepository clienteRepository;

    @Autowired
    private EntityManager entityManager;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void printQueueBitacoraPromotionAndSoftDeleteWorkEndToEnd() {
        Cliente cliente = clienteRepository.saveAndFlush(Cliente.builder()
                .nombreCompleto("Ana Taller")
                .build());
        ModeloResponse modelo = modeloService.crear(new ModeloRequest(
                "Mate Dragon", "Mates", "https://makerworld.com/en/models/77", null, null, null
        ));

        LocalDate baseDate = LocalDate.of(2026, 12, 10);
        PedidoResponse pedido = pedidoService.crear(new PedidoRequest(
                null,
                cliente.getId(),
                baseDate,
                baseDate,
                null,
                new BigDecimal("10000.00"),
                null,
                null,
                MedioPago.TRANSFERENCIA,
                EstadoPedido.PENDIENTE_IMPRESION,
                null,
                null,
                null,
                null,
                null,
                List.of(
                        new PedidoProductoRequest(
                                null, modelo.id(), "Mate Dragon principal", 1, new BigDecimal("12000.00"), null, null
                        ),
                        new PedidoProductoRequest(
                                null, null, "Bombilla extra", 1, new BigDecimal("4000.00"), null, null
                        )
                )
        ));

        Long prodDragonId = pedido.productos().get(0).id();
        Long prodExtraId = pedido.productos().get(1).id();

        // 0. Pedido creado en PENDIENTE_IMPRESION ya genera trabajos PENDIENTE sin duplicarlos al iniciar manualmente
        assertThat(trabajoImpresionService.listar(EstadoTrabajo.PENDIENTE, pedido.id(), null)).hasSize(2);

        // 1. Iniciar trabajo y volver a PENDIENTE para reimprimir (sin estado FALLIDO ni PROBLEMA_DETECTADO)
        TrabajoImpresionResponse trabajo1 = trabajoImpresionService.crear(new TrabajoImpresionRequest(
                prodDragonId,
                EstadoTrabajo.IMPRIMIENDO,
                "PLA Silk Dorado",
                new BigDecimal("110.00"),
                new BigDecimal("5.50"),
                null,
                null,
                null,
                null,
                null
        ));
        assertThat(trabajo1.estadoProducto()).isEqualTo(EstadoProducto.IMPRIMIENDO);

        TrabajoImpresionResponse vueltoAPendiente = trabajoImpresionService.actualizar(
                trabajo1.id(),
                new ActualizarTrabajoImpresionRequest(
                        EstadoTrabajo.PENDIENTE,
                        null, null, null,
                        null,
                        "Subir temperatura a 210C",
                        null, null, null
                )
        );
        assertThat(vueltoAPendiente.estado()).isEqualTo(EstadoTrabajo.PENDIENTE);
        assertThat(vueltoAPendiente.estadoProducto()).isEqualTo(EstadoProducto.PENDIENTE_IMPRESION);

        // 2. Completar primer y segundo producto -> pedido pasa a REALIZADO
        TrabajoImpresionResponse impreso1 = trabajoImpresionService.actualizar(
                trabajo1.id(),
                new ActualizarTrabajoImpresionRequest(
                        EstadoTrabajo.IMPRESO,
                        null, null, null,
                        ResultadoBitacora.BIEN,
                        "210C funciono perfecto",
                        "https://drive.google.com/file/d/ok",
                        null, null
                )
        );
        assertThat(impreso1.estadoPedido()).isEqualTo(EstadoPedido.PENDIENTE_IMPRESION);

        TrabajoImpresionResponse trabajo2 = trabajoImpresionService.crear(new TrabajoImpresionRequest(
                prodExtraId, EstadoTrabajo.IMPRESO, "PLA Blanco",
                new BigDecimal("25.00"), new BigDecimal("1.00"),
                ResultadoBitacora.BIEN, null, null, null, null
        ));
        assertThat(trabajo2.estadoPedido()).isEqualTo(EstadoPedido.REALIZADO);
        assertThat(pedidoService.obtenerPorId(pedido.id()).estado()).isEqualTo(EstadoPedido.REALIZADO);
        assertThat(trabajoImpresionService.listar(null, pedido.id(), null)).hasSize(2);

        // 2b. Cancelar un pedido en produccion da de baja sus trabajos de la cola operativa
        PedidoResponse aCancelar = pedidoService.crear(new PedidoRequest(
                null, cliente.getId(), baseDate, baseDate, null, new BigDecimal("5000.00"),
                null, null, MedioPago.EFECTIVO, EstadoPedido.PENDIENTE_IMPRESION,
                null, null, null, null, null,
                List.of(new PedidoProductoRequest(null, null, "Item cancelable", 1, new BigDecimal("10000.00"), null, null))
        ));
        assertThat(trabajoImpresionService.listar(null, aCancelar.id(), null)).hasSize(1);
        pedidoService.cancelar(aCancelar.id());
        assertThat(trabajoImpresionService.listar(null, aCancelar.id(), null)).isEmpty();

        // 3. Bitacora consolidada del modelo
        List<BitacoraModeloEntryResponse> bitacora = trabajoImpresionService
                .listarBitacoraPorModelo(modelo.id(), ResultadoBitacora.BIEN);
        assertThat(bitacora).hasSize(1);
        assertThat(bitacora.get(0).notasTecnicas()).isEqualTo("210C funciono perfecto");

        // 4. Baja logica preserva fila con activo = FALSE y deleted_at IS NOT NULL
        trabajoImpresionService.eliminar(trabajo2.id());
        entityManager.flush();

        Map<String, Object> row = jdbcTemplate.queryForMap(
                "SELECT activo, deleted_at FROM trabajos_impresion WHERE id = ?",
                trabajo2.id()
        );
        assertThat(row.get("activo")).isEqualTo(false);
        assertThat(row.get("deleted_at")).isNotNull();
    }

    @Test
    void updatingPedidoDirectlyToEntregadoPromotesAllActiveItemsAndCompletesQueueJobs() {
        Cliente cliente = clienteRepository.saveAndFlush(Cliente.builder()
                .nombreCompleto("Camila Entrega")
                .build());
        LocalDate baseDate = LocalDate.of(2026, 12, 10);
        PedidoResponse pedido = pedidoService.crear(new PedidoRequest(
                null,
                cliente.getId(),
                baseDate,
                baseDate,
                baseDate.plusDays(14),
                new BigDecimal("5000.00"),
                new BigDecimal("10000.00"),
                null,
                MedioPago.TRANSFERENCIA,
                EstadoPedido.PENDIENTE_IMPRESION,
                null,
                null,
                null,
                null,
                null,
                List.of(new PedidoProductoRequest(
                        null, null, "Mate inicial", 1, new BigDecimal("10000.00"), null, null
                ))
        ));
        assertThat(trabajoImpresionService.listar(EstadoTrabajo.PENDIENTE, pedido.id(), null)).hasSize(1);

        Long existingItemId = pedido.productos().get(0).id();
        PedidoResponse entregado = pedidoService.actualizar(pedido.id(), new PedidoRequest(
                pedido.numeroPedido(),
                cliente.getId(),
                baseDate,
                baseDate,
                baseDate.plusDays(14),
                null,
                null,
                null,
                null,
                EstadoPedido.ENTREGADO,
                false,
                false,
                true,
                "Entregado por edicion",
                null,
                List.of(
                        new PedidoProductoRequest(
                                existingItemId, null, "Mate inicial", 1, new BigDecimal("10000.00"), null, null
                        ),
                        new PedidoProductoRequest(
                                null, null, "Llavero agregado", 1, new BigDecimal("2000.00"), null, null
                        )
                )
        ));

        assertThat(entregado.estado()).isEqualTo(EstadoPedido.ENTREGADO);
        assertThat(entregado.productos())
                .extracting(p -> p.estadoProducto())
                .containsOnly(EstadoProducto.REALIZADO);
        assertThat(trabajoImpresionService.listar(EstadoTrabajo.PENDIENTE, pedido.id(), null)).isEmpty();
        assertThat(trabajoImpresionService.listar(EstadoTrabajo.IMPRIMIENDO, pedido.id(), null)).isEmpty();
        assertThat(trabajoImpresionService.listar(EstadoTrabajo.IMPRESO, pedido.id(), null)).hasSize(1);
    }
}
