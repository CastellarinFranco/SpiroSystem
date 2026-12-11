import { apiRequest } from '../../shared/api/client';
import type {
  ClienteDetalle,
  ClienteRequest,
  ClienteResumen,
  PedidoResumenCliente,
} from './types';

export function listarClientes(q?: string, signal?: AbortSignal): Promise<ClienteResumen[]> {
  const trimmed = q?.trim();
  const query = trimmed ? `?q=${encodeURIComponent(trimmed)}` : '';
  return apiRequest<ClienteResumen[]>(`/clientes${query}`, {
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
): Promise<PedidoResumenCliente[]> {
  return apiRequest<PedidoResumenCliente[]>(`/pedidos?clienteId=${clienteId}`, {
    method: 'GET',
    signal,
  });
}
