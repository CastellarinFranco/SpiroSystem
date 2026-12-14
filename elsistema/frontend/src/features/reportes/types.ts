import type { EstadoPedido, EstadoProducto } from '../pedidos/types';

export interface ClienteFrecuente {
  clienteId: number;
  clienteDisplay: string;
  whatsapp: string | null;
  instagram: string | null;
  cantidadPedidos: number;
  montoTotalFacturado: number;
  montoTotalPagado: number;
  ultimoPedido: string | null;
}

export interface ModeloMasVendido {
  modeloId: number;
  nombre: string;
  categoria: string | null;
  unidadesVendidas: number;
  cantidadPedidos: number;
  ingresosGenerados: number;
}

export interface PendienteImpresionItem {
  pedidoProductoId: number;
  pedidoId: number;
  numeroPedido: number;
  clienteId: number;
  clienteDisplay: string;
  modeloId: number | null;
  modeloNombre: string | null;
  descripcionProducto: string;
  cantidad: number;
  estadoProducto: EstadoProducto;
  fechaEstimada: string | null;
  atrasado: boolean;
}

export interface SaldoPendientePedido {
  pedidoId: number;
  numeroPedido: number;
  clienteId: number;
  clienteDisplay: string;
  estado: EstadoPedido;
  fechaSolicitado: string | null;
  fechaEstimada: string | null;
  montoTotal: number | null;
  montoPagado: number;
  saldoPendiente: number | null;
  aCotizar: boolean;
  excepcionEntrega: boolean;
  notasExcepcion: string | null;
}

export interface ReporteRangoFiltros {
  fechaDesde?: string;
  fechaHasta?: string;
  limit?: number;
}

export type ReporteTabId = 'clientes' | 'pagos' | 'modelos' | 'pendientes' | 'saldos';
