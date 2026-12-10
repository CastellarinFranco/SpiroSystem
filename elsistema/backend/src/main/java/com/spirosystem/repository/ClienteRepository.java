package com.spirosystem.repository;

import com.spirosystem.entities.Cliente;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

public interface ClienteRepository extends JpaRepository<Cliente, Long> {

    Optional<Cliente> findByIdAndActivoTrue(Long id);

    @Query("""
            SELECT c FROM Cliente c
            WHERE c.activo = true
              AND (
                :q IS NULL
                OR LOWER(COALESCE(c.nombreCompleto, '')) LIKE LOWER(CONCAT('%', :q, '%'))
                OR LOWER(COALESCE(c.apodo, '')) LIKE LOWER(CONCAT('%', :q, '%'))
                OR LOWER(COALESCE(c.whatsapp, '')) LIKE LOWER(CONCAT('%', :q, '%'))
                OR LOWER(COALESCE(c.instagram, '')) LIKE LOWER(CONCAT('%', :q, '%'))
              )
            ORDER BY LOWER(COALESCE(NULLIF(c.nombreCompleto, ''), c.apodo)) ASC, c.id ASC
            """)
    List<Cliente> buscarActivos(@Param("q") String q);

    boolean existsByWhatsappAndActivoTrue(String whatsapp);

    boolean existsByWhatsappAndActivoTrueAndIdNot(String whatsapp, Long id);

    boolean existsByInstagramIgnoreCaseAndActivoTrue(String instagram);

    boolean existsByInstagramIgnoreCaseAndActivoTrueAndIdNot(String instagram, Long id);

    @Query(value = """
            SELECT COUNT(*)
            FROM pedidos
            WHERE cliente_id = :clienteId
              AND activo = TRUE
              AND estado NOT IN ('ENTREGADO', 'CANCELADO')
            """, nativeQuery = true)
    long countPedidosActivosEnCurso(@Param("clienteId") Long clienteId);

    @Query(value = """
            SELECT COUNT(id) AS cantidadPedidos,
                   COALESCE(SUM(monto_total), 0) AS totalGastado
            FROM pedidos
            WHERE cliente_id = :clienteId
              AND activo = TRUE
              AND estado <> 'CANCELADO'
            """, nativeQuery = true)
    ClientePedidosResumen obtenerResumenPedidos(@Param("clienteId") Long clienteId);

    interface ClientePedidosResumen {
        Long getCantidadPedidos();

        BigDecimal getTotalGastado();
    }
}
