package com.spirosystem.entities;

import com.spirosystem.enums.EstadoTrabajo;
import com.spirosystem.enums.ResultadoBitacora;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.Instant;

/**
 * Trabajo de impresion ligado a un producto de pedido con bitacora tecnica opcional.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Entity
@Table(name = "trabajos_impresion")
public class TrabajoImpresion extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "pedido_producto_id", nullable = false)
    private PedidoProducto pedidoProducto;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "estado", nullable = false, length = 20)
    private EstadoTrabajo estado = EstadoTrabajo.PENDIENTE;

    @Column(name = "tipo_filamento", length = 80)
    private String tipoFilamento;

    @Column(name = "cantidad_filamento_g", precision = 10, scale = 2)
    private BigDecimal cantidadFilamentoG;

    @Column(name = "horas_impresion", precision = 6, scale = 2)
    private BigDecimal horasImpresion;

    @Enumerated(EnumType.STRING)
    @Column(name = "resultado_bitacora", length = 24)
    private ResultadoBitacora resultadoBitacora;

    @Column(name = "notas_tecnicas", columnDefinition = "TEXT")
    private String notasTecnicas;

    @Column(name = "url_foto_resultado", length = 500)
    private String urlFotoResultado;

    @Column(name = "fecha_inicio")
    private Instant fechaInicio;

    @Column(name = "fecha_fin")
    private Instant fechaFin;
}
