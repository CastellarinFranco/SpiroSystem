import type { EstadoPedido, EstadoTrabajo, ResultadoBitacora } from '../../shared/components/StatusBadge';
import type { EstadoProducto } from '../pedidos/types';

export type { EstadoTrabajo, ResultadoBitacora };

export interface TrabajoImpresion {
  id: number;
  pedidoProductoId: number;
  descripcionProducto: string;
  estadoProducto: EstadoProducto;
  pedidoId: number;
  numeroPedido: number | null;
  estadoPedido: EstadoPedido;
  fechaEstimada: string | null;
  clienteDisplay: string;
  modeloId: number | null;
  modeloNombre: string | null;
  estado: EstadoTrabajo;
  tipoFilamento: string | null;
  cantidadFilamentoG: number | null;
  horasImpresion: number | null;
  resultadoBitacora: ResultadoBitacora | null;
  notasTecnicas: string | null;
  urlFotoResultado: string | null;
  fechaInicio: string | null;
  fechaFin: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ActualizarTrabajoImpresionRequest {
  estado?: EstadoTrabajo | null;
  tipoFilamento?: string | null;
  cantidadFilamentoG?: number | null;
  horasImpresion?: number | null;
  resultadoBitacora?: ResultadoBitacora | null;
  notasTecnicas?: string | null;
  urlFotoResultado?: string | null;
  fechaInicio?: string | null;
  fechaFin?: string | null;
  limpiarCantidadFilamentoG?: boolean;
  limpiarHorasImpresion?: boolean;
  limpiarResultadoBitacora?: boolean;
}
