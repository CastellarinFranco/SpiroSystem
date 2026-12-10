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
 * Entidad JPA para clientes livianos de Spiro (sin DNI ni correo electronico).
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Entity
@Table(name = "clientes")
public class Cliente extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "nombre_completo", length = 120)
    private String nombreCompleto;

    @Column(name = "apodo", length = 80)
    private String apodo;

    @Column(name = "whatsapp", length = 30)
    private String whatsapp;

    @Column(name = "instagram", length = 80)
    private String instagram;

    @Column(name = "notas", columnDefinition = "TEXT")
    private String notas;
}
