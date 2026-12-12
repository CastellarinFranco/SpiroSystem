import { apiRequest } from '../../shared/api/client';
import type {
  ActualizarTrabajoImpresionRequest,
  EstadoTrabajo,
  TrabajoImpresion,
} from './types';

export interface ListarTrabajosFilters {
  estado?: EstadoTrabajo | '';
  pedidoId?: number;
  modeloId?: number;
}

export function listarTrabajos(
  filters: ListarTrabajosFilters = {},
  signal?: AbortSignal,
): Promise<TrabajoImpresion[]> {
  const params = new URLSearchParams();
  if (filters.estado) {
    params.set('estado', filters.estado);
  }
  if (filters.pedidoId !== undefined) {
    params.set('pedidoId', String(filters.pedidoId));
  }
  if (filters.modeloId !== undefined) {
    params.set('modeloId', String(filters.modeloId));
  }
  const qs = params.toString();
  return apiRequest<TrabajoImpresion[]>(`/trabajos-impresion${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    signal,
  });
}

export function obtenerTrabajo(id: number, signal?: AbortSignal): Promise<TrabajoImpresion> {
  return apiRequest<TrabajoImpresion>(`/trabajos-impresion/${id}`, {
    method: 'GET',
    signal,
  });
}

export function actualizarTrabajo(
  id: number,
  payload: ActualizarTrabajoImpresionRequest,
): Promise<TrabajoImpresion> {
  return apiRequest<TrabajoImpresion>(`/trabajos-impresion/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
