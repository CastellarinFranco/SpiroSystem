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
import org.springframework.data.jpa.repository.Modifying;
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

    @Query("SELECT COALESCE(MAX(p.numeroPedido), 0) FROM Pedido p WHERE p.activo = true")
    int findMaxNumeroPedidoActivo();

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE Pedido p SET p.numeroPedido = p.numeroPedido + 1000000 WHERE p.activo = true AND p.numeroPedido > :deletedNumero")
    int desplazarNumerosPosteriores(@Param("deletedNumero") int deletedNumero);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE Pedido p SET p.numeroPedido = p.numeroPedido - 1000001 WHERE p.activo = true AND p.numeroPedido >= 1000000")
    int compactarNumerosDesplazados();

    @Query(value = "SELECT NEXTVAL('seq_pedidos_numero_pedido')", nativeQuery = true)
    int nextNumeroPedido();

    @Query("""
            SELECT DISTINCT p FROM Pedido p
            JOIN FETCH p.cliente c
            LEFT JOIN FETCH p.productos pr
            LEFT JOIN FETCH pr.modelo m
            WHERE p.id = :id AND p.activo = true
            """)
    Optional<Pedido> findByIdActivaConDetalle(@Param("id") Long id);

    @Query("""
            SELECT DISTINCT p FROM Pedido p
            JOIN FETCH p.cliente c
            LEFT JOIN FETCH p.productos pr
            LEFT JOIN FETCH pr.modelo m
            WHERE p.id = :id AND p.activo = false
            """)
    Optional<Pedido> findByIdEliminadoConDetalle(@Param("id") Long id);

    @Query("""
            SELECT DISTINCT p FROM Pedido p
            JOIN FETCH p.cliente c
            LEFT JOIN FETCH p.productos pr
            WHERE p.activo = true AND c.id = :clienteId
            ORDER BY p.fechaSolicitado DESC, p.numeroPedido DESC
            """)
    List<Pedido> findAllActivosByClienteIdOrderByFechaAndNumero(@Param("clienteId") Long clienteId);

    @Query("""
            SELECT DISTINCT p FROM Pedido p
            JOIN FETCH p.cliente c
            LEFT JOIN FETCH p.productos pr
            WHERE p.activo = true
            ORDER BY p.fechaSolicitado DESC, p.numeroPedido DESC
            """)
    List<Pedido> findAllActivosOrderByFechaAndNumero();

    @Query("""
            SELECT p FROM Pedido p
            JOIN FETCH p.cliente c
            WHERE p.activo = true
              AND p.estado <> com.spirosystem.enums.EstadoPedido.CANCELADO
              AND c.activo = true
              AND (:fechaDesde IS NULL OR p.fechaSolicitado >= :fechaDesde)
              AND (:fechaHasta IS NULL OR p.fechaSolicitado <= :fechaHasta)
            ORDER BY p.fechaSolicitado DESC, p.numeroPedido DESC
            """)
    List<Pedido> findActivosParaClientesFrecuentes(
            @Param("fechaDesde") LocalDate fechaDesde,
            @Param("fechaHasta") LocalDate fechaHasta
    );

    @Query("""
            SELECT p FROM Pedido p
            JOIN FETCH p.cliente c
            WHERE p.activo = true
              AND p.estado <> com.spirosystem.enums.EstadoPedido.CANCELADO
              AND (p.montoTotal IS NULL OR COALESCE(p.montoPagado, 0) < p.montoTotal)
            ORDER BY p.fechaEstimada ASC NULLS LAST, p.numeroPedido ASC
            """)
    List<Pedido> findSaldosPendientes();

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
                        OR (:saldo = 'con_saldo' AND p.estado <> com.spirosystem.enums.EstadoPedido.CANCELADO
                            AND (p.montoTotal IS NULL OR p.montoPagado < p.montoTotal))
                        OR (:saldo = 'saldado' AND p.estado <> com.spirosystem.enums.EstadoPedido.CANCELADO
                            AND p.montoTotal IS NOT NULL AND p.montoPagado >= p.montoTotal)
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
                        OR CAST(p.numeroPedido AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                        OR CAST(FUNCTION('translate', LOWER(COALESCE(c.nombreCompleto, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                        OR CAST(FUNCTION('translate', LOWER(COALESCE(c.apodo, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                        OR EXISTS (
                            SELECT 1 FROM PedidoProducto pr
                            WHERE pr.pedido = p AND pr.activo = true
                              AND CAST(FUNCTION('translate', LOWER(COALESCE(pr.descripcionProducto, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                        )
                      )
                    ORDER BY
                      CASE
                        WHEN :orden = 'estado' AND p.estado = com.spirosystem.enums.EstadoPedido.SOLICITADO THEN 1
                        WHEN :orden = 'estado' AND p.estado = com.spirosystem.enums.EstadoPedido.PENDIENTE_IMPRESION THEN 2
                        WHEN :orden = 'estado' AND p.estado = com.spirosystem.enums.EstadoPedido.REALIZADO THEN 3
                        WHEN :orden = 'estado' AND p.estado = com.spirosystem.enums.EstadoPedido.ENTREGADO THEN 4
                        WHEN :orden = 'estado' AND p.estado = com.spirosystem.enums.EstadoPedido.CANCELADO THEN 5
                        ELSE 6
                      END ASC,
                      CASE WHEN :orden = 'monto_desc' AND p.montoTotal IS NULL THEN 1 ELSE 0 END ASC,
                      CASE WHEN :orden = 'monto_desc' THEN p.montoTotal ELSE NULL END DESC,
                      CASE WHEN :orden = 'monto_asc' AND p.montoTotal IS NULL THEN 1 ELSE 0 END ASC,
                      CASE WHEN :orden = 'monto_asc' THEN p.montoTotal ELSE NULL END ASC,
                      CASE WHEN :orden = 'entrega_asc' AND p.fechaEstimada IS NULL THEN 1 ELSE 0 END ASC,
                      CASE WHEN :orden = 'entrega_asc' THEN p.fechaEstimada ELSE NULL END ASC,
                      CASE WHEN :orden = 'fecha_asc' AND p.fechaSolicitado IS NULL THEN 1 ELSE 0 END ASC,
                      CASE WHEN :orden = 'fecha_asc' THEN p.fechaSolicitado ELSE NULL END ASC,
                      CASE WHEN :orden = 'fecha_asc' THEN p.numeroPedido ELSE NULL END ASC,
                      p.fechaSolicitado DESC,
                      p.numeroPedido DESC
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
                        OR (:saldo = 'con_saldo' AND p.estado <> com.spirosystem.enums.EstadoPedido.CANCELADO
                            AND (p.montoTotal IS NULL OR p.montoPagado < p.montoTotal))
                        OR (:saldo = 'saldado' AND p.estado <> com.spirosystem.enums.EstadoPedido.CANCELADO
                            AND p.montoTotal IS NOT NULL AND p.montoPagado >= p.montoTotal)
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
                        OR CAST(p.numeroPedido AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                        OR CAST(FUNCTION('translate', LOWER(COALESCE(c.nombreCompleto, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                        OR CAST(FUNCTION('translate', LOWER(COALESCE(c.apodo, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                        OR EXISTS (
                            SELECT 1 FROM PedidoProducto pr
                            WHERE pr.pedido = p AND pr.activo = true
                              AND CAST(FUNCTION('translate', LOWER(COALESCE(pr.descripcionProducto, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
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
            @Param("orden") String orden,
            @Param("hoy") LocalDate hoy,
            @Param("finSemana") LocalDate finSemana,
            Pageable pageable
    );

    @Query(
            value = """
                    SELECT p.id FROM Pedido p
                    JOIN p.cliente c
                    WHERE p.activo = false
                      AND (
                        :q = ''
                        OR CAST(FUNCTION('translate', LOWER(COALESCE(c.nombreCompleto, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                        OR CAST(FUNCTION('translate', LOWER(COALESCE(c.apodo, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                        OR EXISTS (
                            SELECT 1 FROM PedidoProducto pr
                            WHERE pr.pedido = p
                              AND CAST(FUNCTION('translate', LOWER(COALESCE(pr.descripcionProducto, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                        )
                      )
                    ORDER BY p.deletedAt DESC, p.id DESC
                    """,
            countQuery = """
                    SELECT COUNT(p.id) FROM Pedido p
                    JOIN p.cliente c
                    WHERE p.activo = false
                      AND (
                        :q = ''
                        OR CAST(FUNCTION('translate', LOWER(COALESCE(c.nombreCompleto, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                        OR CAST(FUNCTION('translate', LOWER(COALESCE(c.apodo, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                        OR EXISTS (
                            SELECT 1 FROM PedidoProducto pr
                            WHERE pr.pedido = p
                              AND CAST(FUNCTION('translate', LOWER(COALESCE(pr.descripcionProducto, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                        )
                      )
                    """
    )
    Page<Long> findIdsEliminadosPaginados(
            @Param("q") String qLower,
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
                COALESCE(SUM(CASE WHEN p.activo = true THEN 1L ELSE 0L END), 0L),
                COALESCE(SUM(CASE WHEN p.activo = true AND p.estado = com.spirosystem.enums.EstadoPedido.SOLICITADO THEN 1L ELSE 0L END), 0L),
                COALESCE(SUM(CASE WHEN p.activo = true AND p.estado = com.spirosystem.enums.EstadoPedido.PENDIENTE_IMPRESION THEN 1L ELSE 0L END), 0L),
                COALESCE(SUM(CASE WHEN p.activo = true AND p.estado <> com.spirosystem.enums.EstadoPedido.CANCELADO AND (p.montoTotal IS NULL OR p.montoPagado < p.montoTotal) THEN 1L ELSE 0L END), 0L),
                COALESCE(SUM(CASE WHEN p.activo = true AND p.estado NOT IN (com.spirosystem.enums.EstadoPedido.ENTREGADO, com.spirosystem.enums.EstadoPedido.CANCELADO) AND p.fechaEstimada IS NOT NULL AND p.fechaEstimada >= :hoy AND p.fechaEstimada <= :finSemana THEN 1L ELSE 0L END), 0L),
                COALESCE(SUM(CASE WHEN p.activo = true AND p.estado NOT IN (com.spirosystem.enums.EstadoPedido.ENTREGADO, com.spirosystem.enums.EstadoPedido.CANCELADO) AND p.fechaEstimada IS NOT NULL AND p.fechaEstimada < :hoy THEN 1L ELSE 0L END), 0L),
                COALESCE(SUM(CASE WHEN p.activo = false THEN 1L ELSE 0L END), 0L)
            )
            FROM Pedido p
            """)
    PedidoContadoresResponse obtenerContadoresActivos(@Param("hoy") LocalDate hoy, @Param("finSemana") LocalDate finSemana);
}
