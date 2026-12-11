import { apiRequest } from '../../shared/api/client';
import type { BitacoraModeloEntry, Modelo, ModeloRequest, ResultadoBitacora } from './types';

export interface ListarModelosFilters {
  q?: string;
  categoria?: string;
}

export function listarModelos(
  filters: ListarModelosFilters = {},
  signal?: AbortSignal,
): Promise<Modelo[]> {
  const params = new URLSearchParams();
  const q = filters.q?.trim();
  const categoria = filters.categoria?.trim();
  if (q) {
    params.set('q', q);
  }
  if (categoria) {
    params.set('categoria', categoria);
  }
  const qs = params.toString();
  return apiRequest<Modelo[]>(`/modelos${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    signal,
  });
}

export function obtenerModelo(id: number, signal?: AbortSignal): Promise<Modelo> {
  return apiRequest<Modelo>(`/modelos/${id}`, {
    method: 'GET',
    signal,
  });
}

export function crearModelo(payload: ModeloRequest): Promise<Modelo> {
  return apiRequest<Modelo>('/modelos', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function actualizarModelo(id: number, payload: ModeloRequest): Promise<Modelo> {
  return apiRequest<Modelo>(`/modelos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function eliminarModelo(id: number): Promise<void> {
  return apiRequest<void>(`/modelos/${id}`, {
    method: 'DELETE',
  });
}

export function obtenerBitacoraModelo(
  id: number,
  resultado?: ResultadoBitacora,
  signal?: AbortSignal,
): Promise<BitacoraModeloEntry[]> {
  const query = resultado ? `?resultado=${encodeURIComponent(resultado)}` : '';
  return apiRequest<BitacoraModeloEntry[]>(`/modelos/${id}/bitacora${query}`, {
    method: 'GET',
    signal,
  });
}
