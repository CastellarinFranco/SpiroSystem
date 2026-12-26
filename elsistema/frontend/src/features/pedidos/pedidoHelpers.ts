import type {
  EstadoPedido,
  EstadoProducto,
  FiltroRapidoPedido,
  MedioPago,
  PedidoDetalle,
  PedidoRequest,
  PedidoResumen,
  TipoPago,
} from './types';

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function ceilHalfMoney(total: number): number {
  const totalCents = Math.round(total * 100);
  return Math.ceil(totalCents / 2) / 100;
}

export function isBelowHalfDeposit(paid: number, total: number): boolean {
  return Math.round(paid * 100) * 2 < Math.round(total * 100);
}

export function mergeExceptionNotes(
  existing: string | null | undefined,
  extra: string | null | undefined,
): string | null {
  const merged = [existing, extra]
    .filter((part): part is string => Boolean(part && part.trim()))
    .map((part) => part.trim())
    .join(' · ');
  return merged || null;
}

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(baseIso: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(baseIso.trim());
  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function plus14DaysIso(baseIso?: string | null): string {
  return addDaysIso(baseIso?.trim() || todayIso(), 14);
}

export function formatMedioPagoLabel(medio: MedioPago | string | null | undefined): string {
  switch (medio) {
    case 'EFECTIVO':
      return 'Efectivo';
    case 'TRANSFERENCIA':
      return 'Transferencia';
    case 'MIXTO':
      return 'Mixto';
    default:
      return 'Sin pagos';
  }
}

export function formatTipoPagoLabel(tipo: TipoPago | string): string {
  switch (tipo) {
    case 'SENA':
      return 'Seña';
    case 'PARCIAL':
      return 'Pago parcial';
    case 'SALDO':
      return 'Saldo';
    case 'TOTAL':
      return 'Pago total';
    default:
      return tipo;
  }
}

export function isPedidoAtrasado(pedido: Pick<PedidoResumen, 'estado' | 'fechaEstimada'>): boolean {
  if (
    pedido.estado === 'ENTREGADO' ||
    pedido.estado === 'CANCELADO' ||
    !pedido.fechaEstimada
  ) {
    return false;
  }
  return pedido.fechaEstimada < todayIso();
}

export function matchesQuickFilterClient(
  pedido: PedidoResumen,
  filtro: FiltroRapidoPedido,
): boolean {
  const today = todayIso();
  const weekEnd = addDaysIso(today, 7);
  switch (filtro) {
    case 'EN_CONSULTA':
      return pedido.estado === 'SOLICITADO';
    case 'POR_IMPRIMIR':
      return pedido.estado === 'PENDIENTE_IMPRESION';
    case 'SALDO_PENDIENTE':
      return (
        pedido.estado !== 'CANCELADO' &&
        (pedido.montoTotal === null || pedido.montoPagado < pedido.montoTotal)
      );
    case 'ENTREGAS_SEMANA':
      return (
        pedido.estado !== 'ENTREGADO' &&
        pedido.estado !== 'CANCELADO' &&
        pedido.fechaEstimada !== null &&
        pedido.fechaEstimada >= today &&
        pedido.fechaEstimada <= weekEnd
      );
    case 'ATRASADOS':
      return isPedidoAtrasado(pedido);
    case 'ALL':
    default:
      return true;
  }
}

export interface BuildUpdateOverrides {
  estado?: EstadoPedido;
  fechaEstimada?: string | null;
  excepcionSena?: boolean;
  excepcionPlazo?: boolean;
  excepcionEntrega?: boolean;
  notasExcepcion?: string | null;
  promoteSolicitadoItems?: boolean;
  setAllActiveItemsRealizado?: boolean;
  revertRealizadoItemsToPendiente?: boolean;
}

function resolveUpdatedItemStatus(
  current: EstadoProducto,
  overrides: BuildUpdateOverrides,
): EstadoProducto {
  if (current === 'CANCELADO') {
    return current;
  }
  if (overrides.setAllActiveItemsRealizado) {
    return 'REALIZADO';
  }
  if (overrides.revertRealizadoItemsToPendiente && current === 'REALIZADO') {
    return 'PENDIENTE_IMPRESION';
  }
  if (overrides.promoteSolicitadoItems && current === 'SOLICITADO') {
    return 'PENDIENTE_IMPRESION';
  }
  return current;
}

/**
 * Builds a complete PUT /api/v1/pedidos/{id} payload preserving existing items and flags.
 */
export function buildPedidoUpdatePayload(
  detail: PedidoDetalle,
  overrides: BuildUpdateOverrides = {},
): PedidoRequest {
  const nextEstado = overrides.estado ?? detail.estado;
  const nextFechaEstimada =
    overrides.fechaEstimada !== undefined ? overrides.fechaEstimada : detail.fechaEstimada;

  return {
    numeroPedido: detail.numeroPedido,
    clienteId: detail.clienteId,
    fechaSolicitado: detail.fechaSolicitado,
    fechaSenado: detail.fechaSenado,
    fechaEstimada: nextFechaEstimada,
    montoTotal: detail.montoTotal,
    estado: nextEstado,
    excepcionSena: overrides.excepcionSena ?? detail.excepcionSena,
    excepcionPlazo: overrides.excepcionPlazo ?? detail.excepcionPlazo,
    excepcionEntrega: overrides.excepcionEntrega ?? detail.excepcionEntrega,
    notasExcepcion:
      overrides.notasExcepcion !== undefined ? overrides.notasExcepcion : detail.notasExcepcion,
    notas: detail.notas,
    productos: detail.productos.map((item) => ({
      id: item.id,
      modeloId: item.modeloId,
      descripcionProducto: item.descripcionProducto,
      cantidad: item.cantidad,
      precioUnitario: item.precioUnitario,
      rutaArchivoAjustado: item.rutaArchivoAjustado,
      estadoProducto: resolveUpdatedItemStatus(item.estadoProducto, overrides),
    })),
  };
}
