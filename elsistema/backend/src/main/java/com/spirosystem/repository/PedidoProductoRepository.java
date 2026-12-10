package com.spirosystem.repository;

import com.spirosystem.entities.PedidoProducto;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface PedidoProductoRepository extends JpaRepository<PedidoProducto, Long> {

    Optional<PedidoProducto> findByIdAndPedidoIdAndActivoTrue(Long id, Long pedidoId);
}
