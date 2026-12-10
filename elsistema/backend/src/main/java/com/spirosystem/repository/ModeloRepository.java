package com.spirosystem.repository;

import com.spirosystem.entities.Modelo;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ModeloRepository extends JpaRepository<Modelo, Long> {

    Optional<Modelo> findByIdAndActivoTrue(Long id);

    @Query("""
            SELECT m FROM Modelo m
            WHERE m.activo = true
              AND (
                :categoria IS NULL
                OR LOWER(COALESCE(m.categoria, '')) = LOWER(:categoria)
              )
              AND (
                :q IS NULL
                OR LOWER(m.nombre) LIKE LOWER(CONCAT('%', :q, '%'))
                OR LOWER(COALESCE(m.categoria, '')) LIKE LOWER(CONCAT('%', :q, '%'))
                OR LOWER(COALESCE(m.notasTecnicas, '')) LIKE LOWER(CONCAT('%', :q, '%'))
              )
            ORDER BY LOWER(m.nombre) ASC, m.id ASC
            """)
    List<Modelo> buscarActivos(@Param("q") String q, @Param("categoria") String categoria);
}
