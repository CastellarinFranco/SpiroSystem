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
                OR CAST(FUNCTION('translate', LOWER(COALESCE(m.categoria, '')), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio') AS string)
                   = CAST(FUNCTION('translate', LOWER(:categoria), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio') AS string)
              )
              AND (
                :q IS NULL
                OR CAST(FUNCTION('translate', LOWER(COALESCE(m.nombre, '')), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio') AS string)
                   LIKE CONCAT('%', CAST(FUNCTION('translate', LOWER(:q), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio') AS string), '%')
                OR CAST(FUNCTION('translate', LOWER(COALESCE(m.categoria, '')), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio') AS string)
                   LIKE CONCAT('%', CAST(FUNCTION('translate', LOWER(:q), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio') AS string), '%')
                OR CAST(FUNCTION('translate', LOWER(COALESCE(m.notasTecnicas, '')), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio') AS string)
                   LIKE CONCAT('%', CAST(FUNCTION('translate', LOWER(:q), 'áéíóúüñàèìòùâêîôûäëïö', 'aeiouunaeiouaeiouaeio') AS string), '%')
              )
            ORDER BY LOWER(m.nombre) ASC, m.id ASC
            """)
    List<Modelo> buscarActivos(@Param("q") String q, @Param("categoria") String categoria);
}
