package com.spirosystem.repository;

import com.spirosystem.entities.Cliente;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class ClienteRepositoryTest {

    @Autowired
    private ClienteRepository clienteRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void buscarActivosFiltersAcrossAllFourFieldsAndExcludesSoftDeleted() {
        Cliente ana = clienteRepository.saveAndFlush(Cliente.builder()
                .nombreCompleto("Ana Gomez")
                .apodo("Anita")
                .whatsapp("+54 9 351 111-1111")
                .instagram("@anita.3d")
                .build());

        Cliente bruno = clienteRepository.saveAndFlush(Cliente.builder()
                .apodo("Brunito")
                .whatsapp("3512223333")
                .instagram("@BrunoPrint")
                .build());

        Cliente inactivo = Cliente.builder()
                .nombreCompleto("Ana Inactiva")
                .apodo("Ghost")
                .whatsapp("3519999999")
                .instagram("@ghost3d")
                .build();
        inactivo.markDeleted();
        clienteRepository.saveAndFlush(inactivo);

        assertThat(clienteRepository.buscarActivos(""))
                .extracting(Cliente::getId)
                .contains(ana.getId(), bruno.getId())
                .doesNotContain(inactivo.getId());

        assertThat(clienteRepository.buscarActivos("gomez"))
                .extracting(Cliente::getId)
                .containsExactly(ana.getId());

        assertThat(clienteRepository.buscarActivos("brunito"))
                .extracting(Cliente::getId)
                .containsExactly(bruno.getId());

        assertThat(clienteRepository.buscarActivos("2223333"))
                .extracting(Cliente::getId)
                .containsExactly(bruno.getId());

        assertThat(clienteRepository.buscarActivos("anita.3d"))
                .extracting(Cliente::getId)
                .containsExactly(ana.getId());

        assertThat(clienteRepository.buscarActivos("ghost")).isEmpty();
    }

    @Test
    void uniquenessChecksIgnoreSelfAndSoftDeletedClients() {
        Cliente activo = clienteRepository.saveAndFlush(Cliente.builder()
                .nombreCompleto("Lucia Perez")
                .whatsapp("3514445555")
                .instagram("@LuPerez")
                .build());

        Cliente eliminado = Cliente.builder()
                .nombreCompleto("Marcos Viejo")
                .whatsapp("3516667777")
                .instagram("@marcos3d")
                .build();
        eliminado.markDeleted();
        clienteRepository.saveAndFlush(eliminado);

        assertThat(clienteRepository.existsByWhatsappAndActivoTrue("3514445555")).isTrue();
        assertThat(clienteRepository.existsByWhatsappAndActivoTrueAndIdNot("3514445555", activo.getId())).isFalse();
        assertThat(clienteRepository.existsByInstagramIgnoreCaseAndActivoTrue("@luperez")).isTrue();
        assertThat(clienteRepository.existsByInstagramIgnoreCaseAndActivoTrueAndIdNot("@luperez", activo.getId())).isFalse();

        // Soft-deleted contacts can be reused
        assertThat(clienteRepository.existsByWhatsappAndActivoTrue("3516667777")).isFalse();
        assertThat(clienteRepository.existsByInstagramIgnoreCaseAndActivoTrue("@MARCOS3D")).isFalse();
    }

    @Test
    void nativePedidoQueriesDistinguishInProgressAndSummaryTotals() {
        Cliente conEnCurso = clienteRepository.saveAndFlush(Cliente.builder()
                .apodo("ClienteConCurso")
                .build());
        Cliente soloHistoricos = clienteRepository.saveAndFlush(Cliente.builder()
                .apodo("ClienteHistorico")
                .build());

        jdbcTemplate.update(
                "INSERT INTO pedidos (numero_pedido, cliente_id, monto_total, estado, activo) VALUES (101, ?, 15000.00, 'PENDIENTE_IMPRESION', TRUE)",
                conEnCurso.getId()
        );
        jdbcTemplate.update(
                "INSERT INTO pedidos (numero_pedido, cliente_id, monto_total, estado, activo) VALUES (102, ?, 8000.00, 'CANCELADO', TRUE)",
                conEnCurso.getId()
        );
        jdbcTemplate.update(
                "INSERT INTO pedidos (numero_pedido, cliente_id, monto_total, estado, activo) VALUES (103, ?, 5000.00, 'ENTREGADO', FALSE)",
                conEnCurso.getId()
        );

        jdbcTemplate.update(
                "INSERT INTO pedidos (numero_pedido, cliente_id, monto_total, monto_pagado, estado, activo) VALUES (104, ?, 12000.00, 12000.00, 'ENTREGADO', TRUE)",
                soloHistoricos.getId()
        );
        jdbcTemplate.update(
                "INSERT INTO pedidos (numero_pedido, cliente_id, monto_total, estado, activo) VALUES (105, ?, 4000.00, 'CANCELADO', TRUE)",
                soloHistoricos.getId()
        );
        jdbcTemplate.update(
                "INSERT INTO pedidos (numero_pedido, cliente_id, monto_total, estado, activo) VALUES (106, ?, 9000.00, 'SOLICITADO', FALSE)",
                soloHistoricos.getId()
        );

        Cliente conDeudaEntregado = clienteRepository.saveAndFlush(Cliente.builder()
                .apodo("ClienteDeudaEntregado")
                .build());
        jdbcTemplate.update(
                "INSERT INTO pedidos (numero_pedido, cliente_id, monto_total, monto_pagado, estado, activo) VALUES (107, ?, 12000.00, 5000.00, 'ENTREGADO', TRUE)",
                conDeudaEntregado.getId()
        );

        assertThat(clienteRepository.countPedidosActivosEnCurso(conEnCurso.getId())).isEqualTo(1L);
        assertThat(clienteRepository.countPedidosActivosEnCurso(soloHistoricos.getId())).isZero();
        assertThat(clienteRepository.countPedidosActivosEnCurso(conDeudaEntregado.getId())).isEqualTo(1L);

        // Busqueda con caracteres latinos extendidos (cedilla, tilde portuguesa)
        Cliente francois = clienteRepository.saveAndFlush(Cliente.builder()
                .nombreCompleto("François São")
                .build());
        assertThat(clienteRepository.buscarActivos("francois"))
                .extracting(Cliente::getId)
                .contains(francois.getId());
        assertThat(clienteRepository.buscarActivos("sao"))
                .extracting(Cliente::getId)
                .contains(francois.getId());

        // Escape literal de comodines LIKE (% y _)
        Cliente literalPct = clienteRepository.saveAndFlush(Cliente.builder()
                .apodo("Promo 100% Real")
                .build());
        Cliente otherNum = clienteRepository.saveAndFlush(Cliente.builder()
                .apodo("Promo 1000 Real")
                .build());
        assertThat(clienteRepository.buscarActivos("100!%"))
                .extracting(Cliente::getId)
                .contains(literalPct.getId())
                .doesNotContain(otherNum.getId());

        ClienteRepository.ClientePedidosResumen resumenCurso =
                clienteRepository.obtenerResumenPedidos(conEnCurso.getId());
        assertThat(resumenCurso.getCantidadPedidos()).isEqualTo(1L);
        assertThat(resumenCurso.getTotalGastado()).isEqualByComparingTo(new BigDecimal("15000.00"));

        ClienteRepository.ClientePedidosResumen resumenHistorico =
                clienteRepository.obtenerResumenPedidos(soloHistoricos.getId());
        assertThat(resumenHistorico.getCantidadPedidos()).isEqualTo(1L);
        assertThat(resumenHistorico.getTotalGastado()).isEqualByComparingTo(new BigDecimal("12000.00"));

        Cliente sinPedidos = clienteRepository.saveAndFlush(Cliente.builder().apodo("Nuevo").build());
        ClienteRepository.ClientePedidosResumen resumenVacio =
                clienteRepository.obtenerResumenPedidos(sinPedidos.getId());
        assertThat(resumenVacio.getCantidadPedidos()).isZero();
        assertThat(resumenVacio.getTotalGastado()).isEqualByComparingTo(BigDecimal.ZERO);
    }
}
