package com.spirosystem;

import com.spirosystem.entities.BaseEntity;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("test")
class SchemaValidationTest {

    @Autowired
    private JdbcTemplate jdbcTemplate;

    static class TestAuditableEntity extends BaseEntity {
    }

    @Test
    void flywayCreatesSixCoreTablesWithoutPrintersOrAuth() {
        List<String> tables = jdbcTemplate.queryForList(
                "SELECT LOWER(table_name) FROM information_schema.tables WHERE LOWER(table_schema) = 'public'",
                String.class
        );

        assertThat(tables).contains(
                "clientes",
                "modelos",
                "pedidos",
                "pedido_productos",
                "pagos_pedido",
                "trabajos_impresion"
        );
        assertThat(tables).doesNotContain("impresoras", "usuarios", "users");
    }

    @Test
    void pedidosAllowNullPricesWhileTrabajosRejectFallidoStatus() {
        jdbcTemplate.update("INSERT INTO clientes (apodo) VALUES ('Frida')");
        Long clienteId = jdbcTemplate.queryForObject(
                "SELECT id FROM clientes WHERE apodo = 'Frida'",
                Long.class
        );

        jdbcTemplate.update(
                "INSERT INTO pedidos (numero_pedido, cliente_id, estado) VALUES (44, ?, 'SOLICITADO')",
                clienteId
        );
        Long pedidoId = jdbcTemplate.queryForObject(
                "SELECT id FROM pedidos WHERE numero_pedido = 44",
                Long.class
        );

        jdbcTemplate.update(
                "INSERT INTO pedido_productos (pedido_id, descripcion_producto, cantidad) VALUES (?, '2 ganchitos', 2)",
                pedidoId
        );
        Long prodId = jdbcTemplate.queryForObject(
                "SELECT id FROM pedido_productos WHERE pedido_id = ?",
                Long.class,
                pedidoId
        );

        assertThatThrownBy(() -> jdbcTemplate.update(
                "INSERT INTO trabajos_impresion (pedido_producto_id, estado) VALUES (?, 'FALLIDO')",
                prodId
        )).isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void postgresqlMigrationContainsPartialUniqueIndexes() throws Exception {
        ClassPathResource resource = new ClassPathResource("db/migration/postgresql/V2__partial_unique_indexes.sql");
        assertThat(resource.exists()).isTrue();
        String sql = resource.getContentAsString(StandardCharsets.UTF_8);

        assertThat(sql).contains("ux_clientes_whatsapp_activo");
        assertThat(sql).contains("ux_clientes_instagram_activo");
        assertThat(sql).contains("WHERE activo = TRUE");
    }

    @Test
    void baseEntityInitializesActiveAndSupportsSoftDelete() {
        TestAuditableEntity entity = new TestAuditableEntity();
        assertThat(entity.isActivo()).isTrue();
        assertThat(entity.getDeletedAt()).isNull();

        entity.markDeleted();

        assertThat(entity.isActivo()).isFalse();
        assertThat(entity.getDeletedAt()).isNotNull();
    }
}
