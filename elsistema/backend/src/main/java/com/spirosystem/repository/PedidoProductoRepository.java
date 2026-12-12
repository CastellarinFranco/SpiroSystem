package com.spirosystem.repository;

import com.spirosystem.entities.PedidoProducto;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PedidoProductoRepository extends JpaRepository<PedidoProducto, Long> {

    Optional<PedidoProducto> findByIdAndPedidoIdAndActivoTrue(Long id, Long pedidoId);

    @Query("""
            SELECT pp FROM PedidoProducto pp
            JOIN FETCH pp.pedido p
            JOIN FETCH p.cliente c
            LEFT JOIN FETCH pp.modelo m
            WHERE pp.id = :id
              AND pp.activo = true
              AND p.activo = true
            """)
    Optional<PedidoProducto> findByIdAndActivoTrueAndPedidoActivoTrue(@Param("id") Long id);

    @Query("""
            SELECT pp FROM PedidoProducto pp
            JOIN FETCH pp.pedido p
            JOIN FETCH p.cliente c
            LEFT JOIN FETCH pp.modelo m
            WHERE pp.activo = true
              AND p.activo = true
            ORDER BY p.fechaEstimada ASC NULLS LAST, p.numeroPedido ASC, pp.id ASC
            """)
    List<PedidoProducto> findAllActivosConPedidoClienteYModelo();
}
