package com.spirosystem.repository;

import com.spirosystem.dto.PedidoContadoresResponse;
import com.spirosystem.entities.Pedido;
import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.MedioPago;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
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

    @Query(
            value = """
                    SELECT p.id FROM Pedido p
                    JOIN p.cliente c
                    WHERE p.activo = true
                      AND (:estado IS NULL OR p.estado = :estado)
                      AND (:clienteId IS NULL OR c.id = :clienteId)
                      AND (:medioPago IS NULL OR p.medioPago = :medioPago)
                      AND (
                        :saldo = ''
                        OR (:saldo = 'con_saldo' AND (p.montoTotal IS NULL OR p.montoPagado < p.montoTotal))
                        OR (:saldo = 'saldado' AND p.montoTotal IS NOT NULL AND p.montoPagado >= p.montoTotal)
                      )
                      AND (
                        :filtro = ''
                        OR (:filtro = 'EN_CONSULTA' AND p.estado = com.spirosystem.enums.EstadoPedido.SOLICITADO)
                        OR (:filtro = 'POR_IMPRIMIR' AND p.estado = com.spirosystem.enums.EstadoPedido.PENDIENTE_IMPRESION)
                        OR (:filtro = 'SALDO_PENDIENTE' AND p.estado <> com.spirosystem.enums.EstadoPedido.CANCELADO
                            AND (p.montoTotal IS NULL OR p.montoPagado < p.montoTotal))
                        OR (:filtro = 'ENTREGAS_SEMANA' AND p.estado NOT IN (com.spirosystem.enums.EstadoPedido.ENTREGADO, com.spirosystem.enums.EstadoPedido.CANCELADO)
                            AND p.fechaEstimada IS NOT NULL AND p.fechaEstimada >= :hoy AND p.fechaEstimada <= :finSemana)
                        OR (:filtro = 'ATRASADOS' AND p.estado NOT IN (com.spirosystem.enums.EstadoPedido.ENTREGADO, com.spirosystem.enums.EstadoPedido.CANCELADO)
                            AND p.fechaEstimada IS NOT NULL AND p.fechaEstimada < :hoy)
                      )
                      AND (
                        :q = ''
                        OR CAST(p.numeroPedido AS string) LIKE CONCAT('%', :q, '%')
                        OR CAST(FUNCTION('translate', LOWER(COALESCE(c.nombreCompleto, '')), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio') AS string) LIKE CONCAT('%', :q, '%')
                        OR CAST(FUNCTION('translate', LOWER(COALESCE(c.apodo, '')), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio') AS string) LIKE CONCAT('%', :q, '%')
                        OR EXISTS (
                            SELECT 1 FROM PedidoProducto pr
                            WHERE pr.pedido = p AND pr.activo = true
                              AND CAST(FUNCTION('translate', LOWER(COALESCE(pr.descripcionProducto, '')), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio') AS string) LIKE CONCAT('%', :q, '%')
                        )
                      )
                    ORDER BY p.fechaSolicitado DESC, p.numeroPedido DESC
                    """,
            countQuery = """
                    SELECT COUNT(p.id) FROM Pedido p
                    JOIN p.cliente c
                    WHERE p.activo = true
                      AND (:estado IS NULL OR p.estado = :estado)
                      AND (:clienteId IS NULL OR c.id = :clienteId)
                      AND (:medioPago IS NULL OR p.medioPago = :medioPago)
                      AND (
                        :saldo = ''
                        OR (:saldo = 'con_saldo' AND (p.montoTotal IS NULL OR p.montoPagado < p.montoTotal))
                        OR (:saldo = 'saldado' AND p.montoTotal IS NOT NULL AND p.montoPagado >= p.montoTotal)
                      )
                      AND (
                        :filtro = ''
                        OR (:filtro = 'EN_CONSULTA' AND p.estado = com.spirosystem.enums.EstadoPedido.SOLICITADO)
                        OR (:filtro = 'POR_IMPRIMIR' AND p.estado = com.spirosystem.enums.EstadoPedido.PENDIENTE_IMPRESION)
                        OR (:filtro = 'SALDO_PENDIENTE' AND p.estado <> com.spirosystem.enums.EstadoPedido.CANCELADO
                            AND (p.montoTotal IS NULL OR p.montoPagado < p.montoTotal))
                        OR (:filtro = 'ENTREGAS_SEMANA' AND p.estado NOT IN (com.spirosystem.enums.EstadoPedido.ENTREGADO, com.spirosystem.enums.EstadoPedido.CANCELADO)
                            AND p.fechaEstimada IS NOT NULL AND p.fechaEstimada >= :hoy AND p.fechaEstimada <= :finSemana)
                        OR (:filtro = 'ATRASADOS' AND p.estado NOT IN (com.spirosystem.enums.EstadoPedido.ENTREGADO, com.spirosystem.enums.EstadoPedido.CANCELADO)
                            AND p.fechaEstimada IS NOT NULL AND p.fechaEstimada < :hoy)
                      )
                      AND (
                        :q = ''
                        OR CAST(p.numeroPedido AS string) LIKE CONCAT('%', :q, '%')
                        OR CAST(FUNCTION('translate', LOWER(COALESCE(c.nombreCompleto, '')), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio') AS string) LIKE CONCAT('%', :q, '%')
                        OR CAST(FUNCTION('translate', LOWER(COALESCE(c.apodo, '')), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio') AS string) LIKE CONCAT('%', :q, '%')
                        OR EXISTS (
                            SELECT 1 FROM PedidoProducto pr
                            WHERE pr.pedido = p AND pr.activo = true
                              AND CAST(FUNCTION('translate', LOWER(COALESCE(pr.descripcionProducto, '')), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio') AS string) LIKE CONCAT('%', :q, '%')
                        )
                      )
                    """
    )
    Page<Long> findIdsActivosPaginados(
            @Param("estado") EstadoPedido estado,
            @Param("clienteId") Long clienteId,
            @Param("medioPago") MedioPago medioPago,
            @Param("saldo") String saldo,
            @Param("filtro") String filtro,
            @Param("q") String qLower,
            @Param("hoy") LocalDate hoy,
            @Param("finSemana") LocalDate finSemana,
            Pageable pageable
    );

    @Query("""
            SELECT DISTINCT p FROM Pedido p
            JOIN FETCH p.cliente c
            LEFT JOIN FETCH p.productos pr
            WHERE p.id IN :ids
            """)
    List<Pedido> findAllByIdsWithClienteAndProductos(@Param("ids") List<Long> ids);

    @Query("""
            SELECT new com.spirosystem.dto.PedidoContadoresResponse(
                COUNT(p.id),
                COALESCE(SUM(CASE WHEN p.estado = com.spirosystem.enums.EstadoPedido.SOLICITADO THEN 1L ELSE 0L END), 0L),
                COALESCE(SUM(CASE WHEN p.estado = com.spirosystem.enums.EstadoPedido.PENDIENTE_IMPRESION THEN 1L ELSE 0L END), 0L),
                COALESCE(SUM(CASE WHEN p.estado <> com.spirosystem.enums.EstadoPedido.CANCELADO AND (p.montoTotal IS NULL OR p.montoPagado < p.montoTotal) THEN 1L ELSE 0L END), 0L),
                COALESCE(SUM(CASE WHEN p.estado NOT IN (com.spirosystem.enums.EstadoPedido.ENTREGADO, com.spirosystem.enums.EstadoPedido.CANCELADO) AND p.fechaEstimada IS NOT NULL AND p.fechaEstimada >= :hoy AND p.fechaEstimada <= :finSemana THEN 1L ELSE 0L END), 0L),
                COALESCE(SUM(CASE WHEN p.estado NOT IN (com.spirosystem.enums.EstadoPedido.ENTREGADO, com.spirosystem.enums.EstadoPedido.CANCELADO) AND p.fechaEstimada IS NOT NULL AND p.fechaEstimada < :hoy THEN 1L ELSE 0L END), 0L)
            )
            FROM Pedido p
            WHERE p.activo = true
            """)
    PedidoContadoresResponse obtenerContadoresActivos(@Param("hoy") LocalDate hoy, @Param("finSemana") LocalDate finSemana);
}
