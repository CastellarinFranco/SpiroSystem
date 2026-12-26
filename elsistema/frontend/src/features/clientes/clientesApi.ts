import { apiRequest, type PageResponse } from '../../shared/api/client';
import type { PedidoResumen } from '../pedidos/types';
import type {
  CanalContactoFiltro,
  ClienteDetalle,
  ClienteOrden,
  ClienteRequest,
  ClienteResumen,
} from './types';

export interface ListarClientesPaginadosParams {
  page?: number;
  size?: number;
  nombre?: string;
  whatsapp?: string;
  instagram?: string;
  canal?: CanalContactoFiltro;
  orden?: ClienteOrden;
}

export function listarClientes(q?: string, signal?: AbortSignal): Promise<ClienteResumen[]> {
  const trimmed = q?.trim();
  const query = trimmed ? `?q=${encodeURIComponent(trimmed)}` : '';
  return apiRequest<ClienteResumen[]>(`/clientes${query}`, {
    method: 'GET',
    signal,
  });
}

export function listarClientesPaginados(
  params: ListarClientesPaginadosParams = {},
  signal?: AbortSignal,
): Promise<PageResponse<ClienteResumen>> {
  const search = new URLSearchParams();
  search.set('page', String(params.page ?? 0));
  search.set('size', String(params.size ?? 10));
  if (params.nombre?.trim()) {
    search.set('nombre', params.nombre.trim());
  }
  if (params.whatsapp?.trim()) {
    search.set('whatsapp', params.whatsapp.trim());
  }
  if (params.instagram?.trim()) {
    search.set('instagram', params.instagram.trim());
  }
  if (params.canal) {
    search.set('canal', params.canal);
  }
  if (params.orden) {
    search.set('orden', params.orden);
  }
  return apiRequest<PageResponse<ClienteResumen>>(`/clientes/paginado?${search.toString()}`, {
    method: 'GET',
    signal,
  });
}

export function obtenerCliente(id: number, signal?: AbortSignal): Promise<ClienteDetalle> {
  return apiRequest<ClienteDetalle>(`/clientes/${id}`, {
    method: 'GET',
    signal,
  });
}

export function crearCliente(payload: ClienteRequest): Promise<ClienteDetalle> {
  return apiRequest<ClienteDetalle>('/clientes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function actualizarCliente(id: number, payload: ClienteRequest): Promise<ClienteDetalle> {
  return apiRequest<ClienteDetalle>(`/clientes/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function eliminarCliente(id: number): Promise<void> {
  return apiRequest<void>(`/clientes/${id}`, {
    method: 'DELETE',
  });
}

export function listarPedidosPorCliente(
  clienteId: number,
  signal?: AbortSignal,
): Promise<PedidoResumen[]> {
  return apiRequest<PedidoResumen[]>(`/pedidos?clienteId=${clienteId}`, {
    method: 'GET',
    signal,
  });
}
