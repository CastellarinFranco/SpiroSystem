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
                :categoria = ''
                OR CAST(FUNCTION('translate', LOWER(COALESCE(m.categoria, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) = :categoria
              )
              AND (
                :q = ''
                OR CAST(FUNCTION('translate', LOWER(COALESCE(m.nombre, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                OR CAST(FUNCTION('translate', LOWER(COALESCE(m.categoria, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
                OR CAST(FUNCTION('translate', LOWER(COALESCE(m.notasTecnicas, '')), 'áéíóúüñàèìòùâêîôûäëïöçãõåýÿ', 'aeiouunaeiouaeiouaeiocaoayy') AS string) LIKE CONCAT('%', :q, '%') ESCAPE '!'
              )
            ORDER BY LOWER(m.nombre) ASC, m.id ASC
            """)
    List<Modelo> buscarActivos(@Param("q") String q, @Param("categoria") String categoria);
}
