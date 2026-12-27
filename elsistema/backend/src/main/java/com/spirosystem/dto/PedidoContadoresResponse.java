package com.spirosystem.dto;

/**
 * Contadores agregados de pedidos activos para vistas rapidas.
 */
public record PedidoContadoresResponse(
        long todos,
        long enConsulta,
        long porImprimir,
        long saldoPendiente,
        long entregasSemana,
        long atrasados,
        long eliminados
) {
}
