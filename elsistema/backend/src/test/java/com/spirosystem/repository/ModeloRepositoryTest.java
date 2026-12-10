package com.spirosystem.repository;

import com.spirosystem.entities.Modelo;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class ModeloRepositoryTest {

    @Autowired
    private ModeloRepository modeloRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void buscarActivosFiltersByQueryAndCategoryAndExcludesSoftDeleted() {
        Modelo dragon = modeloRepository.saveAndFlush(Modelo.builder()
                .nombre("Dragon Articulado")
                .categoria("Decoracion")
                .urlOrigen("https://makerworld.com/en/models/12345")
                .notasTecnicas("Usar PLA silk a 205C")
                .build());

        Modelo llavero = modeloRepository.saveAndFlush(Modelo.builder()
                .nombre("Llavero Goku")
                .categoria("Llaveros")
                .rutaArchivoLocal("D:\\Spiro\\STL\\llavero-goku.stl")
                .build());

        Modelo minimo = modeloRepository.saveAndFlush(Modelo.builder()
                .nombre("Aro Simple")
                .build());

        Modelo inactivo = Modelo.builder()
                .nombre("Dragon Descartado")
                .categoria("Decoracion")
                .build();
        inactivo.markDeleted();
        modeloRepository.saveAndFlush(inactivo);

        assertThat(modeloRepository.buscarActivos(null, null))
                .extracting(Modelo::getId)
                .containsExactly(minimo.getId(), dragon.getId(), llavero.getId());

        assertThat(modeloRepository.buscarActivos("pla silk", null))
                .extracting(Modelo::getId)
                .containsExactly(dragon.getId());

        assertThat(modeloRepository.buscarActivos(null, "decoracion"))
                .extracting(Modelo::getId)
                .containsExactly(dragon.getId());

        assertThat(modeloRepository.buscarActivos("goku", "LLAVEROS"))
                .extracting(Modelo::getId)
                .containsExactly(llavero.getId());

        assertThat(modeloRepository.buscarActivos("descartado", null)).isEmpty();
        assertThat(modeloRepository.findByIdAndActivoTrue(inactivo.getId())).isEmpty();
    }

    @Test
    void softDeletePreservesForeignKeyIntegrityWithPedidoProductos() {
        Modelo modelo = modeloRepository.saveAndFlush(Modelo.builder()
                .nombre("Maceta Groot")
                .categoria("Decoracion")
                .build());

        jdbcTemplate.update("INSERT INTO clientes (apodo) VALUES ('ClienteModeloTest')");
        Long clienteId = jdbcTemplate.queryForObject(
                "SELECT id FROM clientes WHERE apodo = 'ClienteModeloTest'",
                Long.class
        );
        jdbcTemplate.update(
                "INSERT INTO pedidos (numero_pedido, cliente_id, estado) VALUES (501, ?, 'PENDIENTE_IMPRESION')",
                clienteId
        );
        Long pedidoId = jdbcTemplate.queryForObject(
                "SELECT id FROM pedidos WHERE numero_pedido = 501",
                Long.class
        );
        jdbcTemplate.update(
                "INSERT INTO pedido_productos (pedido_id, modelo_id, descripcion_producto, cantidad, estado_producto) VALUES (?, ?, 'Maceta Groot x1', 1, 'PENDIENTE_IMPRESION')",
                pedidoId,
                modelo.getId()
        );

        modelo.markDeleted();
        modeloRepository.saveAndFlush(modelo);

        assertThat(modeloRepository.findByIdAndActivoTrue(modelo.getId())).isEmpty();
        Integer linkedItems = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM pedido_productos WHERE modelo_id = ?",
                Integer.class,
                modelo.getId()
        );
        assertThat(linkedItems).isEqualTo(1);
    }
}
