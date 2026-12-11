package com.spirosystem.repository;

import com.spirosystem.entities.PagoPedido;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PagoPedidoRepository extends JpaRepository<PagoPedido, Long> {

    List<PagoPedido> findAllByPedidoIdAndActivoTrueOrderByFechaPagoAscIdAsc(Long pedidoId);

    Optional<PagoPedido> findByIdAndPedidoIdAndActivoTrue(Long id, Long pedidoId);
}
