import './StatusBadge.css';

export type EstadoPedido =
  | 'SOLICITADO'
  | 'PENDIENTE_IMPRESION'
  | 'REALIZADO'
  | 'ENTREGADO'
  | 'CANCELADO';

export type EstadoTrabajo = 'PENDIENTE' | 'IMPRIMIENDO' | 'IMPRESO';

export type ResultadoBitacora = 'BIEN' | 'CON_DETALLES' | 'PROBLEMA_DETECTADO';

export type SpiroStatus = EstadoPedido | EstadoTrabajo | ResultadoBitacora;

type BadgeVariant = 'warn' | 'info' | 'ok' | 'danger' | 'neutral';

const STATUS_MAP: Record<SpiroStatus, { label: string; variant: BadgeVariant }> = {
  SOLICITADO: { label: 'Solicitado', variant: 'warn' },
  PENDIENTE_IMPRESION: { label: 'Pendiente de impresión', variant: 'info' },
  REALIZADO: { label: 'Realizado', variant: 'ok' },
  ENTREGADO: { label: 'Entregado', variant: 'ok' },
  CANCELADO: { label: 'Cancelado', variant: 'danger' },
  PENDIENTE: { label: 'Pendiente', variant: 'info' },
  IMPRIMIENDO: { label: 'Imprimiendo', variant: 'info' },
  IMPRESO: { label: 'Impreso', variant: 'ok' },
  BIEN: { label: 'Bien', variant: 'ok' },
  CON_DETALLES: { label: 'Con detalles', variant: 'warn' },
  PROBLEMA_DETECTADO: { label: 'Problema detectado', variant: 'danger' },
};

export interface StatusBadgeProps {
  status: SpiroStatus | string;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const mapped =
    status in STATUS_MAP
      ? STATUS_MAP[status as SpiroStatus]
      : { label: status, variant: 'neutral' as const };

  return (
    <span className={`spiro-status-badge spiro-status-badge--${mapped.variant}`}>
      {mapped.label}
    </span>
  );
}
