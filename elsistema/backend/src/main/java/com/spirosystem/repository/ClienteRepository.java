package com.spirosystem.repository;

import com.spirosystem.entities.Cliente;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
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
                :q = ''
                OR CAST(FUNCTION('translate', LOWER(COALESCE(c.nombreCompleto, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                OR CAST(FUNCTION('translate', LOWER(COALESCE(c.apodo, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                OR CAST(FUNCTION('translate', LOWER(COALESCE(c.whatsapp, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                OR CAST(FUNCTION('translate', LOWER(COALESCE(c.instagram, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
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
              AND (
                estado NOT IN ('ENTREGADO', 'CANCELADO')
                OR (estado = 'ENTREGADO' AND (monto_total IS NULL OR monto_pagado < monto_total))
              )
            """, nativeQuery = true)
    long countPedidosActivosEnCurso(@Param("clienteId") Long clienteId);

    @Query(value = """
            SELECT COUNT(id) AS "cantidadPedidos",
                   COALESCE(SUM(monto_total), 0) AS "totalGastado"
            FROM pedidos
            WHERE cliente_id = :clienteId
              AND activo = TRUE
              AND estado <> 'CANCELADO'
            """, nativeQuery = true)
    ClientePedidosResumen obtenerResumenPedidos(@Param("clienteId") Long clienteId);

    @Query("""
            SELECT c FROM Cliente c
            WHERE c.activo = true
              AND (
                :nombre = ''
                OR CAST(FUNCTION('translate', LOWER(COALESCE(c.nombreCompleto, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :nombre, '%') ESCAPE '!'
                OR CAST(FUNCTION('translate', LOWER(COALESCE(c.apodo, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :nombre, '%') ESCAPE '!'
              )
              AND (:wa = '' OR CAST(FUNCTION('translate', LOWER(COALESCE(c.whatsapp, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :wa, '%') ESCAPE '!')
              AND (:ig = '' OR CAST(FUNCTION('translate', LOWER(COALESCE(c.instagram, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :ig, '%') ESCAPE '!')
              AND (
                :canal = ''
                OR (:canal = 'whatsapp' AND TRIM(COALESCE(c.whatsapp, '')) <> '')
                OR (:canal = 'instagram' AND TRIM(COALESCE(c.instagram, '')) <> '')
                OR (:canal = 'ambos' AND TRIM(COALESCE(c.whatsapp, '')) <> '' AND TRIM(COALESCE(c.instagram, '')) <> '')
                OR (:canal = 'sin_contacto' AND TRIM(COALESCE(c.whatsapp, '')) = '' AND TRIM(COALESCE(c.instagram, '')) = '')
              )
            ORDER BY c.createdAt DESC, c.id DESC
            """)
    Page<Cliente> buscarActivosPaginadosRecientes(
            @Param("nombre") String nombre,
            @Param("wa") String whatsapp,
            @Param("ig") String instagram,
            @Param("canal") String canal,
            Pageable pageable
    );

    @Query("""
            SELECT c FROM Cliente c
            WHERE c.activo = true
              AND (
                :nombre = ''
                OR CAST(FUNCTION('translate', LOWER(COALESCE(c.nombreCompleto, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :nombre, '%') ESCAPE '!'
                OR CAST(FUNCTION('translate', LOWER(COALESCE(c.apodo, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :nombre, '%') ESCAPE '!'
              )
              AND (:wa = '' OR CAST(FUNCTION('translate', LOWER(COALESCE(c.whatsapp, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :wa, '%') ESCAPE '!')
              AND (:ig = '' OR CAST(FUNCTION('translate', LOWER(COALESCE(c.instagram, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :ig, '%') ESCAPE '!')
              AND (
                :canal = ''
                OR (:canal = 'whatsapp' AND TRIM(COALESCE(c.whatsapp, '')) <> '')
                OR (:canal = 'instagram' AND TRIM(COALESCE(c.instagram, '')) <> '')
                OR (:canal = 'ambos' AND TRIM(COALESCE(c.whatsapp, '')) <> '' AND TRIM(COALESCE(c.instagram, '')) <> '')
                OR (:canal = 'sin_contacto' AND TRIM(COALESCE(c.whatsapp, '')) = '' AND TRIM(COALESCE(c.instagram, '')) = '')
              )
            ORDER BY LOWER(COALESCE(NULLIF(c.nombreCompleto, ''), c.apodo)) ASC, c.id ASC
            """)
    Page<Cliente> buscarActivosPaginadosAz(
            @Param("nombre") String nombre,
            @Param("wa") String whatsapp,
            @Param("ig") String instagram,
            @Param("canal") String canal,
            Pageable pageable
    );

    @Query("""
            SELECT c FROM Cliente c
            WHERE c.activo = true
              AND (
                :nombre = ''
                OR CAST(FUNCTION('translate', LOWER(COALESCE(c.nombreCompleto, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :nombre, '%') ESCAPE '!'
                OR CAST(FUNCTION('translate', LOWER(COALESCE(c.apodo, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :nombre, '%') ESCAPE '!'
              )
              AND (:wa = '' OR CAST(FUNCTION('translate', LOWER(COALESCE(c.whatsapp, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :wa, '%') ESCAPE '!')
              AND (:ig = '' OR CAST(FUNCTION('translate', LOWER(COALESCE(c.instagram, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :ig, '%') ESCAPE '!')
              AND (
                :canal = ''
                OR (:canal = 'whatsapp' AND TRIM(COALESCE(c.whatsapp, '')) <> '')
                OR (:canal = 'instagram' AND TRIM(COALESCE(c.instagram, '')) <> '')
                OR (:canal = 'ambos' AND TRIM(COALESCE(c.whatsapp, '')) <> '' AND TRIM(COALESCE(c.instagram, '')) <> '')
                OR (:canal = 'sin_contacto' AND TRIM(COALESCE(c.whatsapp, '')) = '' AND TRIM(COALESCE(c.instagram, '')) = '')
              )
            ORDER BY LOWER(COALESCE(NULLIF(c.nombreCompleto, ''), c.apodo)) DESC, c.id DESC
            """)
    Page<Cliente> buscarActivosPaginadosZa(
            @Param("nombre") String nombre,
            @Param("wa") String whatsapp,
            @Param("ig") String instagram,
            @Param("canal") String canal,
            Pageable pageable
    );

    interface ClientePedidosResumen {
        Long getCantidadPedidos();

        BigDecimal getTotalGastado();
    }
}
