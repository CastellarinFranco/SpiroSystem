package com.spirosystem.entities;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Entidad JPA para la biblioteca de modelos 3D de Spiro (solo nombre obligatorio, sin binarios).
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Entity
@Table(name = "modelos")
public class Modelo extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "nombre", nullable = false, length = 120)
    private String nombre;

    @Column(name = "categoria", length = 60)
    private String categoria;

    @Column(name = "url_origen", length = 500)
    private String urlOrigen;

    @Column(name = "ruta_archivo_local", length = 500)
    private String rutaArchivoLocal;

    @Column(name = "url_publicidad_drive", length = 500)
    private String urlPublicidadDrive;

    @Column(name = "notas_tecnicas", columnDefinition = "TEXT")
    private String notasTecnicas;
}
