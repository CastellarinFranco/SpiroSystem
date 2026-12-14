import type { EstadoTrabajo, ResultadoBitacora } from '../../shared/components/StatusBadge';

export type { ResultadoBitacora };

export interface Modelo {
  id: number;
  nombre: string;
  categoria: string | null;
  urlOrigen: string | null;
  rutaArchivoLocal: string | null;
  urlPublicidadDrive: string | null;
  notasTecnicas: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ModeloRequest {
  nombre: string;
  categoria: string | null;
  urlOrigen: string | null;
  rutaArchivoLocal: string | null;
  urlPublicidadDrive: string | null;
  notasTecnicas: string | null;
}

export interface BitacoraModeloEntry {
  trabajoId: number;
  pedidoId: number;
  numeroPedido: number | null;
  pedidoProductoId: number;
  descripcionProducto: string;
  clienteDisplay: string;
  estado: EstadoTrabajo;
  resultadoBitacora: ResultadoBitacora | null;
  tipoFilamento: string | null;
  cantidadFilamentoG: number | null;
  horasImpresion: number | null;
  notasTecnicas: string | null;
  urlFotoResultado: string | null;
  fechaInicio: string | null;
  fechaFin: string | null;
  createdAt: string;
}

export type ModeloRecursoFiltro = '' | 'origen' | 'drive' | 'ruta';
