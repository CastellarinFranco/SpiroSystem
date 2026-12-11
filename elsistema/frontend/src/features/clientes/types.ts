export interface ClienteResumen {
  id: number;
  nombreCompleto: string | null;
  apodo: string | null;
  whatsapp: string | null;
  instagram: string | null;
  createdAt: string;
}

export interface ClienteDetalle {
  id: number;
  nombreCompleto: string | null;
  apodo: string | null;
  whatsapp: string | null;
  instagram: string | null;
  notas: string | null;
  cantidadPedidos: number;
  totalGastado: number;
  createdAt: string;
  updatedAt: string;
}

export interface ClienteRequest {
  nombreCompleto: string | null;
  apodo: string | null;
  whatsapp: string | null;
  instagram: string | null;
  notas: string | null;
}

export interface PedidoResumenCliente {
  id: number;
  numeroPedido: number | null;
  clienteId: number;
  clienteDisplay: string;
  fechaSolicitado: string | null;
  fechaEstimada: string | null;
  montoSena: number | null;
  montoPagado: number;
  montoTotal: number | null;
  saldoPendiente: number | null;
  medioPago: string | null;
  estado: string;
  tieneExcepcion: boolean;
  cantidadProductos: number;
}

export type CanalContactoFiltro = '' | 'whatsapp' | 'instagram' | 'ambos' | 'sin_contacto';

export type ClienteOrden = 'recientes' | 'az' | 'za';

export function getClienteDisplayName(cliente: Pick<ClienteResumen, 'nombreCompleto' | 'apodo'>): string {
  return cliente.nombreCompleto?.trim() || cliente.apodo?.trim() || 'Sin nombre';
}
