package com.spirosystem.repository;

import com.spirosystem.entities.Cliente;
import com.spirosystem.entities.Modelo;
import com.spirosystem.entities.Pedido;
import com.spirosystem.entities.PedidoProducto;
import com.spirosystem.entities.TrabajoImpresion;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.EstadoProducto;
import com.spirosystem.enums.EstadoTrabajo;
import com.spirosystem.enums.ResultadoBitacora;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class TrabajoImpresionRepositoryTest {

    @Autowired
    private TrabajoImpresionRepository trabajoImpresionRepository;

    @Autowired
    private PedidoProductoRepository pedidoProductoRepository;

    @Autowired
    private PedidoRepository pedidoRepository;

    @Autowired
    private ClienteRepository clienteRepository;

    @Autowired
    private ModeloRepository modeloRepository;

    @Test
    void filtersActiveQueueOrderedByFechaEstimadaAndExcludesSoftDeleted() {
        Cliente cliente = clienteRepository.saveAndFlush(Cliente.builder().apodo("Frida").build());
        Modelo modelo = modeloRepository.saveAndFlush(Modelo.builder().nombre("Dragon").build());

        int base = pedidoRepository.findMaxNumeroPedido() + 1;
        Pedido sinFecha = Pedido.builder()
                .numeroPedido(base)
                .cliente(cliente)
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build();
        PedidoProducto prodSinFecha = PedidoProducto.builder()
                .modelo(modelo)
                .descripcionProducto("Dragon sin fecha")
                .cantidad(1)
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION)
                .build();
        sinFecha.agregarProducto(prodSinFecha);
        pedidoRepository.saveAndFlush(sinFecha);

        Pedido urgente = Pedido.builder()
                .numeroPedido(base + 1)
                .cliente(cliente)
                .fechaEstimada(LocalDate.of(2026, 12, 15))
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build();
        PedidoProducto prodUrgente = PedidoProducto.builder()
                .modelo(null)
                .descripcionProducto("Llavero urgente")
                .cantidad(2)
                .estadoProducto(EstadoProducto.IMPRIMIENDO)
                .build();
        urgente.agregarProducto(prodUrgente);
        pedidoRepository.saveAndFlush(urgente);

        TrabajoImpresion trabajoSinFecha = trabajoImpresionRepository.saveAndFlush(TrabajoImpresion.builder()
                .pedidoProducto(prodSinFecha)
                .estado(EstadoTrabajo.PENDIENTE)
                .build());

        TrabajoImpresion trabajoUrgente = trabajoImpresionRepository.saveAndFlush(TrabajoImpresion.builder()
                .pedidoProducto(prodUrgente)
                .estado(EstadoTrabajo.IMPRIMIENDO)
                .tipoFilamento("PLA Dorado")
                .cantidadFilamentoG(new BigDecimal("45.50"))
                .horasImpresion(new BigDecimal("2.25"))
                .fechaInicio(Instant.parse("2026-12-10T10:00:00Z"))
                .build());

        TrabajoImpresion eliminado = TrabajoImpresion.builder()
                .pedidoProducto(prodUrgente)
                .estado(EstadoTrabajo.PENDIENTE)
                .build();
        eliminado.markDeleted();
        trabajoImpresionRepository.saveAndFlush(eliminado);

        assertThat(pedidoProductoRepository.findByIdAndActivoTrueAndPedidoActivoTrue(prodSinFecha.getId()))
                .isPresent();

        List<TrabajoImpresion> cola = trabajoImpresionRepository.findActivosConFiltros(null, null, null);
        assertThat(cola)
                .extracting(TrabajoImpresion::getId)
                .containsSubsequence(trabajoUrgente.getId(), trabajoSinFecha.getId())
                .doesNotContain(eliminado.getId());

        assertThat(trabajoImpresionRepository.findActivosConFiltros(EstadoTrabajo.PENDIENTE, null, modelo.getId()))
                .extracting(TrabajoImpresion::getId)
                .containsExactly(trabajoSinFecha.getId());

        assertThat(trabajoImpresionRepository.findByIdActivaConContexto(eliminado.getId())).isEmpty();
        assertThat(trabajoImpresionRepository.existsByPedidoProductoIdAndEstadoAndActivoTrueAndIdNot(
                prodUrgente.getId(), EstadoTrabajo.IMPRIMIENDO, trabajoSinFecha.getId()
        )).isTrue();

        Pedido entregado = Pedido.builder()
                .numeroPedido(base + 2)
                .cliente(cliente)
                .estado(EstadoPedido.ENTREGADO)
                .build();
        PedidoProducto prodEntregado = PedidoProducto.builder()
                .modelo(modelo)
                .descripcionProducto("Producto ya entregado")
                .cantidad(1)
                .estadoProducto(EstadoProducto.REALIZADO)
                .build();
        entregado.agregarProducto(prodEntregado);
        pedidoRepository.saveAndFlush(entregado);

        TrabajoImpresion pendienteEnEntregado = trabajoImpresionRepository.saveAndFlush(TrabajoImpresion.builder()
                .pedidoProducto(prodEntregado)
                .estado(EstadoTrabajo.PENDIENTE)
                .build());
        TrabajoImpresion impresoEnEntregado = trabajoImpresionRepository.saveAndFlush(TrabajoImpresion.builder()
                .pedidoProducto(prodEntregado)
                .estado(EstadoTrabajo.IMPRESO)
                .build());

        assertThat(trabajoImpresionRepository.findActivosConFiltros(null, entregado.getId(), null))
                .extracting(TrabajoImpresion::getId)
                .containsExactly(impresoEnEntregado.getId())
                .doesNotContain(pendienteEnEntregado.getId());
    }

    @Test
    void listsModelBitacoraInReverseChronologicalOrderWithOptionalResultFilter() {
        Cliente cliente = clienteRepository.saveAndFlush(Cliente.builder().apodo("Leo").build());
        Modelo dragon = modeloRepository.saveAndFlush(Modelo.builder().nombre("Dragon Bitacora").build());
        Modelo maceta = modeloRepository.saveAndFlush(Modelo.builder().nombre("Maceta").build());

        int base = pedidoRepository.findMaxNumeroPedido() + 1;
        Pedido pedido = Pedido.builder()
                .numeroPedido(base)
                .cliente(cliente)
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build();
        PedidoProducto prodDragon = PedidoProducto.builder()
                .modelo(dragon)
                .descripcionProducto("Dragon grande")
                .cantidad(1)
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION)
                .build();
        PedidoProducto prodMaceta = PedidoProducto.builder()
                .modelo(maceta)
                .descripcionProducto("Maceta")
                .cantidad(1)
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION)
                .build();
        pedido.agregarProducto(prodDragon);
        pedido.agregarProducto(prodMaceta);
        pedidoRepository.saveAndFlush(pedido);

        TrabajoImpresion antiguoConDetalles = trabajoImpresionRepository.saveAndFlush(TrabajoImpresion.builder()
                .pedidoProducto(prodDragon)
                .estado(EstadoTrabajo.IMPRESO)
                .resultadoBitacora(ResultadoBitacora.CON_DETALLES)
                .notasTecnicas("Detalle leve en base")
                .fechaInicio(Instant.parse("2026-12-08T10:00:00Z"))
                .build());

        TrabajoImpresion recienteBien = trabajoImpresionRepository.saveAndFlush(TrabajoImpresion.builder()
                .pedidoProducto(prodDragon)
                .estado(EstadoTrabajo.IMPRESO)
                .resultadoBitacora(ResultadoBitacora.BIEN)
                .notasTecnicas("Con brim 6mm salio perfecto")
                .fechaInicio(Instant.parse("2026-12-09T10:00:00Z"))
                .fechaFin(Instant.parse("2026-12-09T14:00:00Z"))
                .build());

        trabajoImpresionRepository.saveAndFlush(TrabajoImpresion.builder()
                .pedidoProducto(prodMaceta)
                .estado(EstadoTrabajo.IMPRESO)
                .resultadoBitacora(ResultadoBitacora.BIEN)
                .fechaFin(Instant.parse("2026-12-10T10:00:00Z"))
                .build());

        List<TrabajoImpresion> todaBitacora = trabajoImpresionRepository.findBitacoraPorModelo(dragon.getId(), null);
        assertThat(todaBitacora)
                .extracting(TrabajoImpresion::getId)
                .containsExactly(recienteBien.getId(), antiguoConDetalles.getId());

        List<TrabajoImpresion> soloDetalles = trabajoImpresionRepository
                .findBitacoraPorModelo(dragon.getId(), ResultadoBitacora.CON_DETALLES);
        assertThat(soloDetalles)
                .extracting(TrabajoImpresion::getId)
                .containsExactly(antiguoConDetalles.getId());
    }

    @Test
    void excludesBlankPendingPlaceholdersFromModelBitacoraWhileKeepingAnnotatedOnes() {
        Cliente cliente = clienteRepository.saveAndFlush(Cliente.builder().apodo("Mia").build());
        Modelo modelo = modeloRepository.saveAndFlush(Modelo.builder().nombre("Llama Bitacora").build());

        int base = pedidoRepository.findMaxNumeroPedido() + 1;
        Pedido pedido = Pedido.builder()
                .numeroPedido(base)
                .cliente(cliente)
                .estado(EstadoPedido.PENDIENTE_IMPRESION)
                .build();
        PedidoProducto prod = PedidoProducto.builder()
                .modelo(modelo)
                .descripcionProducto("Llama")
                .cantidad(1)
                .estadoProducto(EstadoProducto.PENDIENTE_IMPRESION)
                .build();
        pedido.agregarProducto(prod);
        pedidoRepository.saveAndFlush(pedido);

        TrabajoImpresion blankPending = trabajoImpresionRepository.saveAndFlush(TrabajoImpresion.builder()
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.PENDIENTE)
                .build());

        TrabajoImpresion pendingWithNote = trabajoImpresionRepository.saveAndFlush(TrabajoImpresion.builder()
                .pedidoProducto(prod)
                .estado(EstadoTrabajo.PENDIENTE)
                .notasTecnicas("Probar boquilla 0.4")
                .build());

        List<TrabajoImpresion> bitacora = trabajoImpresionRepository.findBitacoraPorModelo(modelo.getId(), null);
        assertThat(bitacora)
                .extracting(TrabajoImpresion::getId)
                .contains(pendingWithNote.getId())
                .doesNotContain(blankPending.getId());
    }
}
