import type { EstadoPedido } from '../../shared/components/StatusBadge';

export type { EstadoPedido };

export type EstadoProducto =
  | 'SOLICITADO'
  | 'PENDIENTE_IMPRESION'
  | 'IMPRIMIENDO'
  | 'REALIZADO'
  | 'CANCELADO';

export type MedioPago = 'EFECTIVO' | 'TRANSFERENCIA' | 'MIXTO';

export type MedioPagoIndividual = 'EFECTIVO' | 'TRANSFERENCIA';

export type TipoPago = 'SENA' | 'PARCIAL' | 'SALDO' | 'TOTAL';

export type FiltroRapidoPedido =
  | 'ALL'
  | 'EN_CONSULTA'
  | 'POR_IMPRIMIR'
  | 'SALDO_PENDIENTE'
  | 'ENTREGAS_SEMANA'
  | 'ATRASADOS'
  | 'ELIMINADOS';

export type PedidoOrden =
  | 'fecha_desc'
  | 'fecha_asc'
  | 'entrega_asc'
  | 'monto_desc'
  | 'monto_asc'
  | 'estado';

export interface PedidoResumen {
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
  medioPago: MedioPago | null;
  estado: EstadoPedido;
  tieneExcepcion: boolean;
  cantidadProductos: number;
}

export interface PedidoProducto {
  id: number;
  modeloId: number | null;
  modeloNombre: string | null;
  descripcionProducto: string;
  cantidad: number;
  precioUnitario: number | null;
  subtotal: number | null;
  rutaArchivoAjustado: string | null;
  estadoProducto: EstadoProducto;
}

export interface PedidoDetalle {
  id: number;
  numeroPedido: number | null;
  clienteId: number;
  clienteDisplay: string;
  fechaSolicitado: string | null;
  fechaSenado: string | null;
  fechaEstimada: string | null;
  fechaSaldado: string | null;
  fechaEntregado: string | null;
  montoSena: number | null;
  montoPagado: number;
  montoTotal: number | null;
  saldoPendiente: number | null;
  medioPago: MedioPago | null;
  estado: EstadoPedido;
  excepcionSena: boolean;
  excepcionPlazo: boolean;
  excepcionEntrega: boolean;
  notasExcepcion: string | null;
  notas: string | null;
  productos: PedidoProducto[];
  createdAt: string;
  updatedAt: string;
  clienteActivo?: boolean;
  deletedAt?: string | null;
}

export interface PedidoProductoRequest {
  id?: number | null;
  modeloId?: number | null;
  descripcionProducto: string;
  cantidad: number;
  precioUnitario?: number | null;
  rutaArchivoAjustado?: string | null;
  estadoProducto?: EstadoProducto | null;
}

export interface PedidoRequest {
  numeroPedido?: number | null;
  clienteId: number;
  fechaSolicitado?: string | null;
  fechaSenado?: string | null;
  fechaEstimada?: string | null;
  montoSena?: number | null;
  montoPagado?: number | null;
  montoTotal?: number | null;
  medioPago?: MedioPagoIndividual | null;
  estado?: EstadoPedido | null;
  excepcionSena?: boolean | null;
  excepcionPlazo?: boolean | null;
  excepcionEntrega?: boolean | null;
  notasExcepcion?: string | null;
  notas?: string | null;
  productos: PedidoProductoRequest[];
}

export interface EntregarPedidoRequest {
  fechaEntregado?: string | null;
  excepcionEntrega?: boolean | null;
  notasExcepcion?: string | null;
}

export interface PagoPedido {
  id: number;
  pedidoId: number;
  tipo: TipoPago;
  monto: number;
  medioPago: MedioPagoIndividual;
  fechaPago: string;
  observacion: string | null;
  pedidoMontoPagado: number;
  pedidoSaldoPendiente: number | null;
  pedidoMedioPago: MedioPago | null;
  pedidoFechaSaldado: string | null;
  createdAt: string;
}

export interface PagoPedidoRequest {
  tipo: TipoPago;
  monto: number;
  medioPago: MedioPagoIndividual;
  fechaPago?: string | null;
  observacion?: string | null;
}

export interface PedidoContadores {
  todos: number;
  enConsulta: number;
  porImprimir: number;
  saldoPendiente: number;
  entregasSemana: number;
  atrasados: number;
  eliminados?: number;
}
