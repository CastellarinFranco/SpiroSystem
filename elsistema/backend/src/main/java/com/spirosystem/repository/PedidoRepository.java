package com.spirosystem.repository;

import com.spirosystem.entities.Pedido;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PedidoRepository extends JpaRepository<Pedido, Long> {

    Optional<Pedido> findByIdAndActivoTrue(Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Pedido p WHERE p.id = :id AND p.activo = true")
    Optional<Pedido> findByIdAndActivoTrueForUpdate(@Param("id") Long id);

    boolean existsByNumeroPedido(Integer numeroPedido);

    boolean existsByNumeroPedidoAndIdNot(Integer numeroPedido, Long id);

    @Query("SELECT COALESCE(MAX(p.numeroPedido), 0) FROM Pedido p")
    int findMaxNumeroPedido();

    @Query("""
            SELECT DISTINCT p FROM Pedido p
            JOIN FETCH p.cliente c
            LEFT JOIN FETCH p.productos pr
            WHERE p.activo = true
            ORDER BY p.fechaSolicitado DESC, p.numeroPedido DESC
            """)
    List<Pedido> findAllActivosOrderByFechaAndNumero();
}
