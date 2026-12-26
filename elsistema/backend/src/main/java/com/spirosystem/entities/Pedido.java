package com.spirosystem.entities;

import com.spirosystem.enums.EstadoPedido;
import com.spirosystem.enums.MedioPago;
import com.spirosystem.utils.BusinessTime;
import jakarta.persistence.CascadeType;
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
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/**
 * Cabecera de pedido multi-producto con soporte de consulta sin precio y excepciones auditables.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Entity
@Table(name = "pedidos")
public class Pedido extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "numero_pedido", nullable = false, unique = true)
    private Integer numeroPedido;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "cliente_id", nullable = false)
    private Cliente cliente;

    @Builder.Default
    @Column(name = "fecha_solicitado", nullable = false)
    private LocalDate fechaSolicitado = BusinessTime.today();

    @Column(name = "fecha_senado")
    private LocalDate fechaSenado;

    @Column(name = "fecha_estimada")
    private LocalDate fechaEstimada;

    @Column(name = "fecha_saldado")
    private LocalDate fechaSaldado;

    @Column(name = "fecha_entregado")
    private LocalDate fechaEntregado;

    @Builder.Default
    @Column(name = "monto_sena", nullable = false, precision = 12, scale = 2)
    private BigDecimal montoSena = BigDecimal.ZERO;

    @Builder.Default
    @Column(name = "monto_pagado", nullable = false, precision = 12, scale = 2)
    private BigDecimal montoPagado = BigDecimal.ZERO;

    @Column(name = "monto_total", precision = 12, scale = 2)
    private BigDecimal montoTotal;

    @Enumerated(EnumType.STRING)
    @Column(name = "medio_pago", length = 20)
    private MedioPago medioPago;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(name = "estado", nullable = false, length = 30)
    private EstadoPedido estado = EstadoPedido.SOLICITADO;

    @Builder.Default
    @Column(name = "excepcion_sena", nullable = false)
    private boolean excepcionSena = false;

    @Builder.Default
    @Column(name = "excepcion_plazo", nullable = false)
    private boolean excepcionPlazo = false;

    @Builder.Default
    @Column(name = "excepcion_entrega", nullable = false)
    private boolean excepcionEntrega = false;

    @Column(name = "notas_excepcion", columnDefinition = "TEXT")
    private String notasExcepcion;

    @Column(name = "notas", columnDefinition = "TEXT")
    private String notas;

    @Builder.Default
    @OneToMany(mappedBy = "pedido", cascade = CascadeType.ALL)
    @OrderBy("id ASC")
    private List<PedidoProducto> productos = new ArrayList<>();

    public void agregarProducto(PedidoProducto producto) {
        producto.setPedido(this);
        this.productos.add(producto);
    }
}
