package com.spirosystem.services;

import com.spirosystem.dto.ClienteRequest;
import com.spirosystem.dto.ClienteResponse;
import com.spirosystem.dto.ClienteResumenResponse;
import com.spirosystem.dto.ModeloRequest;
import com.spirosystem.dto.ModeloResponse;
import com.spirosystem.dto.PageResponse;
import com.spirosystem.dto.PedidoProductoRequest;
import com.spirosystem.dto.PedidoRequest;
import com.spirosystem.dto.PedidoResponse;
import com.spirosystem.dto.PedidoResumenResponse;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.repository.ClienteRepository;
import com.spirosystem.repository.ModeloRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.jpa.repository.Query;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class AccentInsensitiveSearchIntegrationTest {

    @Autowired
    private ClienteService clienteService;

    @Autowired
    private ModeloService modeloService;

    @Autowired
    private PedidoService pedidoService;

    @Test
    void searchesClientesPedidosAndModelosIgnoringDiacritics() {
        ClienteResponse tiaSandra = clienteService.crear(new ClienteRequest(
                "Tía Sandra",
                "Tía",
                null,
                null,
                null
        ));
        ClienteResponse anaGomez = clienteService.crear(new ClienteRequest(
                "Ana Gómez",
                null,
                null,
                null,
                null
        ));
        ModeloResponse dragon = modeloService.crear(new ModeloRequest(
                "Dragón Articulado",
                "Decoración",
                null,
                null,
                null,
                "Impresión sin soportes"
        ));
        PedidoResponse pedido = pedidoService.crear(new PedidoRequest(
                null,
                tiaSandra.id(),
                LocalDate.now(),
                null,
                LocalDate.now().plusDays(14),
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
                        null,
                        dragon.id(),
                        "Maceta Cósmica",
                        2,
                        new BigDecimal("4500.00"),
                        null,
                        null
                ))
        ));

        List<ClienteResumenResponse> clientesByListarNull = clienteService.listar(null);
        assertThat(clientesByListarNull).extracting(ClienteResumenResponse::id).contains(tiaSandra.id(), anaGomez.id());

        List<ClienteResumenResponse> clientesByListarBlank = clienteService.listar("   ");
        assertThat(clientesByListarBlank).extracting(ClienteResumenResponse::id).contains(tiaSandra.id(), anaGomez.id());

        List<ClienteResumenResponse> clientesByListarUpper = clienteService.listar("TÍA");
        assertThat(clientesByListarUpper).extracting(ClienteResumenResponse::id).contains(tiaSandra.id());

        List<ClienteResumenResponse> clientesByListar = clienteService.listar("tia");
        assertThat(clientesByListar).extracting(ClienteResumenResponse::id).contains(tiaSandra.id());

        PageResponse<ClienteResumenResponse> clientesSinTilde =
                clienteService.listarPaginado(0, 10, "tia", null, null, null, "recientes");
        assertThat(clientesSinTilde.content()).extracting(ClienteResumenResponse::id).contains(tiaSandra.id());

        PageResponse<ClienteResumenResponse> clientesConTilde =
                clienteService.listarPaginado(0, 10, "tía", null, null, null, "recientes");
        assertThat(clientesConTilde.content()).extracting(ClienteResumenResponse::id).contains(tiaSandra.id());

        PageResponse<ClienteResumenResponse> clientesGomez =
                clienteService.listarPaginado(0, 10, "gomez", null, null, null, "recientes");
        assertThat(clientesGomez.content()).extracting(ClienteResumenResponse::id).contains(anaGomez.id());

        PageResponse<PedidoResumenResponse> pedidosPorCliente =
                pedidoService.listarPaginado(0, 10, null, null, "tia", null, null, null, "fecha_desc");
        assertThat(pedidosPorCliente.content()).extracting(PedidoResumenResponse::id).contains(pedido.id());

        PageResponse<PedidoResumenResponse> pedidosPorProducto =
                pedidoService.listarPaginado(0, 10, null, null, "cosmica", null, null, null, "fecha_desc");
        assertThat(pedidosPorProducto.content()).extracting(PedidoResumenResponse::id).contains(pedido.id());

        List<PedidoResumenResponse> pedidosListar = pedidoService.listar(null, null, "tia", null);
        assertThat(pedidosListar).extracting(PedidoResumenResponse::id).contains(pedido.id());

        List<ModeloResponse> modelosSinFiltros = modeloService.listar(null, null);
        assertThat(modelosSinFiltros).extracting(ModeloResponse::id).contains(dragon.id());

        List<ModeloResponse> modelosBlank = modeloService.listar("   ", "   ");
        assertThat(modelosBlank).extracting(ModeloResponse::id).contains(dragon.id());

        List<ModeloResponse> modelosUpperAccented = modeloService.listar("DRAGÓN", "DECORACIÓN");
        assertThat(modelosUpperAccented).extracting(ModeloResponse::id).contains(dragon.id());

        List<ModeloResponse> modelosPorNombre = modeloService.listar("dragon", null);
        assertThat(modelosPorNombre).extracting(ModeloResponse::id).contains(dragon.id());

        List<ModeloResponse> modelosPorCategoria = modeloService.listar(null, "decoracion");
        assertThat(modelosPorCategoria).extracting(ModeloResponse::id).contains(dragon.id());
    }

    @Test
    void repositorySearchQueriesAvoidLowerOnParameters() throws NoSuchMethodException {
        Method clienteMethod = ClienteRepository.class.getMethod("buscarActivos", String.class);
        String clienteQuery = clienteMethod.getAnnotation(Query.class).value();
        assertThat(clienteQuery).doesNotContain("LOWER(:");
        assertThat(clienteQuery).doesNotContain("IS NULL");

        Method modeloMethod = ModeloRepository.class.getMethod("buscarActivos", String.class, String.class);
        String modeloQuery = modeloMethod.getAnnotation(Query.class).value();
        assertThat(modeloQuery).doesNotContain("LOWER(:");
        assertThat(modeloQuery).doesNotContain("IS NULL");
    }
}
