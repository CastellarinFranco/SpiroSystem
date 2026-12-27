import { apiRequest, type PageResponse } from '../../shared/api/client';
import type {
  EntregarPedidoRequest,
  EstadoPedido,
  EstadoProducto,
  FiltroRapidoPedido,
  MedioPago,
  PagoPedido,
  PagoPedidoRequest,
  PedidoContadores,
  PedidoDetalle,
  PedidoOrden,
  PedidoRequest,
  PedidoResumen,
} from './types';

export interface ListarPedidosParams {
  estado?: EstadoPedido | '';
  clienteId?: number;
  q?: string;
  filtro?: Exclude<FiltroRapidoPedido, 'ALL'> | '';
}

export interface ListarPedidosPaginadosParams extends ListarPedidosParams {
  page?: number;
  size?: number;
  saldo?: '' | 'con_saldo' | 'saldado';
  medioPago?: MedioPago | '';
  orden?: PedidoOrden;
}

export function listarPedidos(
  params: ListarPedidosParams = {},
  signal?: AbortSignal,
): Promise<PedidoResumen[]> {
  const search = new URLSearchParams();
  if (params.estado) {
    search.set('estado', params.estado);
  }
  if (params.clienteId !== undefined) {
    search.set('clienteId', String(params.clienteId));
  }
  const q = params.q?.trim();
  if (q) {
    search.set('q', q);
  }
  if (params.filtro) {
    search.set('filtro', params.filtro);
  }
  const qs = search.toString();
  return apiRequest<PedidoResumen[]>(`/pedidos${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    signal,
  });
}

export function listarPedidosPaginados(
  params: ListarPedidosPaginadosParams = {},
  signal?: AbortSignal,
): Promise<PageResponse<PedidoResumen>> {
  const search = new URLSearchParams();
  search.set('page', String(params.page ?? 0));
  search.set('size', String(params.size ?? 10));
  if (params.estado) {
    search.set('estado', params.estado);
  }
  if (params.clienteId !== undefined) {
    search.set('clienteId', String(params.clienteId));
  }
  const q = params.q?.trim();
  if (q) {
    search.set('q', q);
  }
  if (params.filtro) {
    search.set('filtro', params.filtro);
  }
  if (params.saldo) {
    search.set('saldo', params.saldo);
  }
  if (params.medioPago) {
    search.set('medioPago', params.medioPago);
  }
  if (params.orden) {
    search.set('orden', params.orden);
  }
  return apiRequest<PageResponse<PedidoResumen>>(`/pedidos/paginado?${search.toString()}`, {
    method: 'GET',
    signal,
  });
}

export function obtenerContadoresPedidos(signal?: AbortSignal): Promise<PedidoContadores> {
  return apiRequest<PedidoContadores>('/pedidos/contadores', {
    method: 'GET',
    signal,
  });
}

export function obtenerPedido(id: number, signal?: AbortSignal): Promise<PedidoDetalle> {
  return apiRequest<PedidoDetalle>(`/pedidos/${id}`, {
    method: 'GET',
    signal,
  });
}

export function obtenerPedidoEliminado(id: number, signal?: AbortSignal): Promise<PedidoDetalle> {
  return apiRequest<PedidoDetalle>(`/pedidos/eliminados/${id}`, {
    method: 'GET',
    signal,
  });
}

export function crearPedido(payload: PedidoRequest): Promise<PedidoDetalle> {
  return apiRequest<PedidoDetalle>('/pedidos', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function actualizarPedido(id: number, payload: PedidoRequest): Promise<PedidoDetalle> {
  return apiRequest<PedidoDetalle>(`/pedidos/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function actualizarEstadoProducto(
  pedidoId: number,
  productoId: number,
  estadoProducto: EstadoProducto,
): Promise<PedidoDetalle> {
  return apiRequest<PedidoDetalle>(`/pedidos/${pedidoId}/productos/${productoId}/estado`, {
    method: 'PATCH',
    body: JSON.stringify({ estadoProducto }),
  });
}

export function entregarPedido(
  id: number,
  payload?: EntregarPedidoRequest,
): Promise<PedidoDetalle> {
  return apiRequest<PedidoDetalle>(`/pedidos/${id}/entregar`, {
    method: 'PATCH',
    ...(payload !== undefined ? { body: JSON.stringify(payload) } : {}),
  });
}

export function cancelarPedido(id: number): Promise<PedidoDetalle> {
  return apiRequest<PedidoDetalle>(`/pedidos/${id}/cancelar`, {
    method: 'PATCH',
  });
}

export function eliminarPedido(id: number): Promise<void> {
  return apiRequest<void>(`/pedidos/${id}`, {
    method: 'DELETE',
  });
}

export function listarPagos(pedidoId: number, signal?: AbortSignal): Promise<PagoPedido[]> {
  return apiRequest<PagoPedido[]>(`/pedidos/${pedidoId}/pagos`, {
    method: 'GET',
    signal,
  });
}

export function registrarPago(
  pedidoId: number,
  payload: PagoPedidoRequest,
): Promise<PagoPedido> {
  return apiRequest<PagoPedido>(`/pedidos/${pedidoId}/pagos`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function anularPago(pedidoId: number, pagoId: number): Promise<void> {
  return apiRequest<void>(`/pedidos/${pedidoId}/pagos/${pagoId}`, {
    method: 'DELETE',
  });
}
