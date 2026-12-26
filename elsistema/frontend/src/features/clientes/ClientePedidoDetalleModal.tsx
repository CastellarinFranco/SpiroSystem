import { useEffect, useState } from 'react';
import { ModalDialog } from '../../shared/components/ModalDialog';
import { DetailSkeleton } from '../../shared/components/Skeleton';
import { StatusBadge } from '../../shared/components/StatusBadge';
import {
  extractHumanErrorMessage,
  formatDateShort,
  formatMoney,
} from '../../shared/utils/formatters';
import { formatMedioPagoLabel, formatTipoPagoLabel } from '../pedidos/pedidoHelpers';
import { listarPagos, obtenerPedido } from '../pedidos/pedidosApi';
import type { PagoPedido, PedidoDetalle } from '../pedidos/types';
import type { PedidoResumenCliente } from './types';

export interface ClientePedidoDetalleModalProps {
  open: boolean;
  pedidoResumen: PedidoResumenCliente | null;
  onClose: () => void;
}

/**
 * Read-only modal showing products, quantities, notes, and payments for an order clicked from ClientesView.
 */
export function ClientePedidoDetalleModal({
  open,
  pedidoResumen,
  onClose,
}: ClientePedidoDetalleModalProps) {
  const [detail, setDetail] = useState<PedidoDetalle | null>(null);
  const [pagos, setPagos] = useState<PagoPedido[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !pedidoResumen) {
      setDetail(null);
      setPagos([]);
      setError(null);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setDetail(null);
    setPagos([]);

    Promise.all([
      obtenerPedido(pedidoResumen.id, controller.signal),
      listarPagos(pedidoResumen.id, controller.signal),
    ])
      .then(([pedidoDetail, pedidoPagos]) => {
        setDetail(pedidoDetail);
        setPagos(pedidoPagos);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setError(extractHumanErrorMessage(err, 'No se pudo cargar el detalle del pedido.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [open, pedidoResumen?.id]);

  const activeOrder = detail ?? pedidoResumen;
  const orderNumber = activeOrder ? activeOrder.numeroPedido ?? activeOrder.id : '';
  const modalTitle = orderNumber ? `Pedido #${orderNumber}` : 'Detalle del pedido';

  const headerContent = activeOrder ? (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-2)' }}>
      <StatusBadge status={activeOrder.estado} />
      <span className="spiro-secondary-meta" style={{ marginTop: 0 }}>
        {activeOrder.clienteDisplay} · Solicitado: {formatDateShort(activeOrder.fechaSolicitado)} ·
        Entrega est.: {formatDateShort(activeOrder.fechaEstimada)}
      </span>
    </div>
  ) : undefined;

  return (
    <ModalDialog
      open={open}
      title={modalTitle}
      size="lg"
      headerContent={headerContent}
      onClose={onClose}
    >
      <div className="spiro-modal-body">
        {loading ? (
          <DetailSkeleton kpiCount={4} rows={3} label="Cargando detalle del pedido..." />
        ) : error ? (
          <div className="spiro-alert" role="alert">
            {error}
          </div>
        ) : detail ? (
          <>
            <div className="spiro-kpi-grid-4">
              <div className="spiro-kpi-box">
                <span className="spiro-kpi-label">Total</span>
                <span className="spiro-kpi-value">{formatMoney(detail.montoTotal)}</span>
              </div>
              <div className="spiro-kpi-box">
                <span className="spiro-kpi-label">Seña</span>
                <span className="spiro-kpi-value">{formatMoney(detail.montoSena)}</span>
              </div>
              <div className="spiro-kpi-box">
                <span className="spiro-kpi-label">Pagado</span>
                <span className="spiro-kpi-value">{formatMoney(detail.montoPagado)}</span>
              </div>
              <div className="spiro-kpi-box">
                <span className="spiro-kpi-label">Saldo adeudado</span>
                <span className="spiro-kpi-value">
                  {detail.montoTotal === null ? 'A cotizar' : formatMoney(detail.saldoPendiente)}
                </span>
                <span className="spiro-secondary-meta">
                  {detail.medioPago ? `Medio: ${formatMedioPagoLabel(detail.medioPago)}` : 'Sin pagos'}
                </span>
              </div>
            </div>

            {(detail.excepcionSena || detail.excepcionPlazo || detail.excepcionEntrega) && (
              <div className="spiro-alert spiro-alert--warn">
                <span
                  className="spiro-status-badge spiro-status-badge--warn"
                  style={{ marginRight: '8px' }}
                >
                  Excepción aplicada
                </span>
                {detail.notasExcepcion ?? 'Confirmada manualmente.'}
              </div>
            )}

            {detail.notas && <p className="spiro-detail-notes">{detail.notas}</p>}

            <h3 className="spiro-section-subtitle">Productos</h3>
            {detail.productos.map((item) => (
              <div key={item.id} className="spiro-detail-box">
                <div className="spiro-detail-item-row">
                  <div>
                    <strong>{item.descripcionProducto}</strong>
                    {item.modeloNombre && (
                      <span className="spiro-secondary-meta">Modelo: {item.modeloNombre}</span>
                    )}
                    <span className="spiro-secondary-meta">
                      Cant.: {item.cantidad} · Unit.: {formatMoney(item.precioUnitario)} ·
                      Subtotal: {formatMoney(item.subtotal)}
                    </span>
                  </div>
                  <StatusBadge status={item.estadoProducto} />
                </div>
              </div>
            ))}

            <h3 className="spiro-section-subtitle" style={{ marginTop: 'var(--space-4)' }}>
              Pagos registrados
            </h3>
            {pagos.length === 0 ? (
              <p className="spiro-secondary-meta">Sin pagos registrados.</p>
            ) : (
              pagos.map((pg) => (
                <div key={pg.id} className="spiro-detail-box">
                  <div className="spiro-detail-item-row">
                    <div>
                      <strong>
                        {formatTipoPagoLabel(pg.tipo)} — {formatMoney(pg.monto)}
                      </strong>
                      <span className="spiro-secondary-meta">
                        {formatMedioPagoLabel(pg.medioPago)} · {formatDateShort(pg.fechaPago)}
                        {pg.observacion ? ` · ${pg.observacion}` : ''}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </>
        ) : null}
      </div>

      <div className="spiro-modal-actions">
        <button type="button" className="spiro-btn spiro-btn--neutral" onClick={onClose}>
          Cerrar
        </button>
      </div>
    </ModalDialog>
  );
}
