import type {
  EstadoPedido,
  EstadoProducto,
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
  const seen = new Set<string>();
  const uniqueParts: string[] = [];
  for (const raw of [existing, extra]) {
    if (!raw) {
      continue;
    }
    for (const part of raw.split(' · ')) {
      const trimmed = part.trim();
      if (!trimmed) {
        continue;
      }
      const key = trimmed.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        uniqueParts.push(trimmed);
      }
    }
  }
  return uniqueParts.length > 0 ? uniqueParts.join(' · ') : null;
}

export function todayIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
  }).format(new Date());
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
