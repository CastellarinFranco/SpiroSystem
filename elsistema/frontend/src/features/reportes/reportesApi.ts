import { apiRequest } from '../../shared/api/client';
import type {
  ClienteFrecuente,
  ModeloMasVendido,
  PendienteImpresionItem,
  ReporteRangoFiltros,
  SaldoPendientePedido,
} from './types';

function buildRangeQuery(filters: ReporteRangoFiltros = {}): string {
  const params = new URLSearchParams();
  if (filters.fechaDesde?.trim()) {
    params.set('fechaDesde', filters.fechaDesde.trim());
  }
  if (filters.fechaHasta?.trim()) {
    params.set('fechaHasta', filters.fechaHasta.trim());
  }
  if (filters.limit !== undefined) {
    params.set('limit', String(filters.limit));
  }
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function obtenerClientesFrecuentes(
  filters: ReporteRangoFiltros = {},
  signal?: AbortSignal,
): Promise<ClienteFrecuente[]> {
  return apiRequest<ClienteFrecuente[]>(
    `/reportes/clientes-frecuentes${buildRangeQuery(filters)}`,
    { method: 'GET', signal },
  );
}

export function obtenerModelosMasVendidos(
  filters: ReporteRangoFiltros = {},
  signal?: AbortSignal,
): Promise<ModeloMasVendido[]> {
  return apiRequest<ModeloMasVendido[]>(
    `/reportes/modelos-mas-vendidos${buildRangeQuery(filters)}`,
    { method: 'GET', signal },
  );
}

export function obtenerPendientesImpresion(
  signal?: AbortSignal,
): Promise<PendienteImpresionItem[]> {
  return apiRequest<PendienteImpresionItem[]>('/reportes/pendientes-impresion', {
    method: 'GET',
    signal,
  });
}

export function obtenerSaldosPendientes(
  signal?: AbortSignal,
): Promise<SaldoPendientePedido[]> {
  return apiRequest<SaldoPendientePedido[]>('/reportes/saldos-pendientes', {
    method: 'GET',
    signal,
  });
}
