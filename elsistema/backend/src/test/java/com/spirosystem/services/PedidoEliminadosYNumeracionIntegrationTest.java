package com.spirosystem.services;

import com.spirosystem.dto.PageResponse;
import com.spirosystem.dto.PedidoContadoresResponse;
import com.spirosystem.dto.PedidoProductoRequest;
import com.spirosystem.dto.PedidoRequest;
import com.spirosystem.dto.PedidoResponse;
import com.spirosystem.dto.PedidoResumenResponse;
import com.spirosystem.entities.Cliente;
import com.spirosystem.entities.Pedido;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.exceptions.ResourceNotFoundException;
import com.spirosystem.repository.ClienteRepository;
import com.spirosystem.repository.PedidoRepository;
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
class PedidoEliminadosYNumeracionIntegrationTest {

    @Autowired
    private PedidoService pedidoService;

    @Autowired
    private PedidoRepository pedidoRepository;

    @Autowired
    private ClienteRepository clienteRepository;

    private PedidoRequest solicitudBase(Long clienteId, String desc, BigDecimal precio) {
        return new PedidoRequest(
                null,
                clienteId,
                LocalDate.of(2026, 12, 20),
                null,
                null,
                null,
                null,
                null,
                null,
                EstadoPedido.SOLICITADO,
                false,
                false,
                false,
                null,
                "Nota de prueba",
                List.of(new PedidoProductoRequest(null, null, desc, 2, precio, null, null))
        );
    }

    @Test
    void deletingMiddleOrderNullsItsNumberCompactsFollowingAndReusesContinuity() {
        Cliente cliente = clienteRepository.save(Cliente.builder().apodo("Cliente Continuidad").build());
        int base = pedidoRepository.findMaxNumeroPedidoActivo();
        PedidoContadoresResponse contadoresInicial = pedidoService.obtenerContadores();

        PedidoResponse p1 = pedidoService.crear(solicitudBase(cliente.getId(), "Pieza 1", new BigDecimal("1000.00")));
        PedidoResponse p2 = pedidoService.crear(solicitudBase(cliente.getId(), "Pieza 2", null));
        PedidoResponse p3 = pedidoService.crear(solicitudBase(cliente.getId(), "Pieza 3", new BigDecimal("3000.00")));

        assertThat(p1.numeroPedido()).isEqualTo(base + 1);
        assertThat(p2.numeroPedido()).isEqualTo(base + 2);
        assertThat(p3.numeroPedido()).isEqualTo(base + 3);

        // Eliminar el del medio
        pedidoService.eliminar(p2.id());

        Pedido deleted = pedidoRepository.findById(p2.id()).orElseThrow();
        assertThat(deleted.isActivo()).isFalse();
        assertThat(deleted.getNumeroPedido()).isNull();

        // p3 debe compactarse de base + 3 a base + 2
        assertThat(pedidoService.obtenerPorId(p1.id()).numeroPedido()).isEqualTo(base + 1);
        assertThat(pedidoService.obtenerPorId(p3.id()).numeroPedido()).isEqualTo(base + 2);

        // Nuevo pedido debe tomar el correlativo continuo base + 3
        PedidoResponse p4 = pedidoService.crear(solicitudBase(cliente.getId(), "Pieza 4", new BigDecimal("4000.00")));
        assertThat(p4.numeroPedido()).isEqualTo(base + 3);

        // Contadores separan activos vs eliminados
        PedidoContadoresResponse contadores = pedidoService.obtenerContadores();
        assertThat(contadores.todos()).isEqualTo(contadoresInicial.todos() + 3);
        assertThat(contadores.eliminados()).isEqualTo(contadoresInicial.eliminados() + 1);

        // Listado normal NO incluye eliminados
        PageResponse<PedidoResumenResponse> activos = pedidoService.listarPaginado(
                0, 50, null, null, null, "", null, null, "fecha_desc"
        );
        assertThat(activos.content()).extracting(PedidoResumenResponse::id)
                .contains(p1.id(), p3.id(), p4.id())
                .doesNotContain(p2.id());

        // Listado ELIMINADOS muestra unicamente los eliminados sin numero_pedido
        PageResponse<PedidoResumenResponse> eliminados = pedidoService.listarPaginado(
                0, 10, null, null, "Pieza 2", "ELIMINADOS", null, null, "fecha_desc"
        );
        assertThat(eliminados.content()).hasSize(1);
        assertThat(eliminados.content().get(0).id()).isEqualTo(p2.id());
        assertThat(eliminados.content().get(0).numeroPedido()).isNull();
        assertThat(eliminados.content().get(0).cantidadProductos()).isEqualTo(1);

        // Endpoint normal devuelve 404 para eliminado; endpoint /eliminados/{id} devuelve detalle completo
        assertThatThrownBy(() -> pedidoService.obtenerPorId(p2.id()))
                .isInstanceOf(ResourceNotFoundException.class);

        PedidoResponse detalleEliminado = pedidoService.obtenerEliminadoPorId(p2.id());
        assertThat(detalleEliminado.numeroPedido()).isNull();
        assertThat(detalleEliminado.clienteActivo()).isTrue();
        assertThat(detalleEliminado.deletedAt()).isNotNull();
        assertThat(detalleEliminado.productos()).hasSize(1);
        assertThat(detalleEliminado.productos().get(0).descripcionProducto()).isEqualTo("Pieza 2");
        assertThat(detalleEliminado.productos().get(0).precioUnitario()).isNull();
    }
}
