package com.spirosystem.repository;

import com.spirosystem.entities.TrabajoImpresion;
import com.spirosystem.enums.EstadoTrabajo;
import com.spirosystem.enums.ResultadoBitacora;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface TrabajoImpresionRepository extends JpaRepository<TrabajoImpresion, Long> {

    @Query("""
            SELECT t FROM TrabajoImpresion t
            JOIN FETCH t.pedidoProducto pp
            JOIN FETCH pp.pedido p
            JOIN FETCH p.cliente c
            LEFT JOIN FETCH pp.modelo m
            WHERE t.activo = true
              AND pp.activo = true
              AND p.activo = true
              AND (:estado IS NULL OR t.estado = :estado)
              AND (:pedidoId IS NULL OR p.id = :pedidoId)
              AND (:modeloId IS NULL OR m.id = :modeloId)
              AND p.estado <> com.spirosystem.enums.EstadoPedido.CANCELADO
              AND (p.estado <> com.spirosystem.enums.EstadoPedido.ENTREGADO OR t.estado = com.spirosystem.enums.EstadoTrabajo.IMPRESO)
              AND pp.estadoProducto <> com.spirosystem.enums.EstadoProducto.CANCELADO
            ORDER BY p.fechaEstimada ASC NULLS LAST, t.createdAt ASC, t.id ASC
            """)
    List<TrabajoImpresion> findActivosConFiltros(
            @Param("estado") EstadoTrabajo estado,
            @Param("pedidoId") Long pedidoId,
            @Param("modeloId") Long modeloId
    );

    @Query("""
            SELECT t FROM TrabajoImpresion t
            JOIN FETCH t.pedidoProducto pp
            JOIN FETCH pp.pedido p
            JOIN FETCH p.cliente c
            LEFT JOIN FETCH pp.modelo m
            WHERE t.id = :id
              AND t.activo = true
              AND pp.activo = true
              AND p.activo = true
            """)
    Optional<TrabajoImpresion> findByIdActivaConContexto(@Param("id") Long id);

    @Query("""
            SELECT t FROM TrabajoImpresion t
            JOIN FETCH t.pedidoProducto pp
            JOIN FETCH pp.pedido p
            JOIN FETCH p.cliente c
            JOIN FETCH pp.modelo m
            WHERE t.activo = true
              AND pp.activo = true
              AND p.activo = true
              AND m.id = :modeloId
              AND (:resultado IS NULL OR t.resultadoBitacora = :resultado)
              AND (
                    t.estado <> com.spirosystem.enums.EstadoTrabajo.PENDIENTE
                    OR t.resultadoBitacora IS NOT NULL
                    OR t.tipoFilamento IS NOT NULL
                    OR t.cantidadFilamentoG IS NOT NULL
                    OR t.horasImpresion IS NOT NULL
                    OR t.notasTecnicas IS NOT NULL
                    OR t.urlFotoResultado IS NOT NULL
                    OR t.fechaInicio IS NOT NULL
                    OR t.fechaFin IS NOT NULL
                  )
            ORDER BY COALESCE(t.fechaFin, t.fechaInicio, t.createdAt) DESC, t.id DESC
            """)
    List<TrabajoImpresion> findBitacoraPorModelo(
            @Param("modeloId") Long modeloId,
            @Param("resultado") ResultadoBitacora resultado
    );

    boolean existsByPedidoProductoIdAndEstadoAndActivoTrueAndIdNot(
            Long pedidoProductoId,
            EstadoTrabajo estado,
            Long id
    );

    List<TrabajoImpresion> findAllByPedidoProductoIdAndActivoTrue(Long pedidoProductoId);

    List<TrabajoImpresion> findAllByPedidoProductoPedidoIdAndActivoTrue(Long pedidoId);
}
