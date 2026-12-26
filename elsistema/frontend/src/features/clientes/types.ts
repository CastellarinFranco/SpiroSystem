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

export type CanalContactoFiltro = '' | 'whatsapp' | 'instagram' | 'ambos' | 'sin_contacto';

export type ClienteOrden = 'recientes' | 'az' | 'za';

export function getClienteDisplayName(cliente: Pick<ClienteResumen, 'nombreCompleto' | 'apodo'>): string {
  return cliente.nombreCompleto?.trim() || cliente.apodo?.trim() || 'Sin nombre';
}
