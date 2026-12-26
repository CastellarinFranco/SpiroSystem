import { useEffect, useState } from 'react';
import { ModalDialog } from '../../shared/components/ModalDialog';
import { DetailSkeleton } from '../../shared/components/Skeleton';
import { StatusBadge } from '../../shared/components/StatusBadge';
import {
  extractHumanErrorMessage,
  formatDateShort,
  formatMoney,
} from '../../shared/utils/formatters';
import type { PedidoResumen } from '../pedidos/types';
import { ClientePedidoDetalleModal } from './ClientePedidoDetalleModal';
import { listarPedidosPorCliente, obtenerCliente } from './clientesApi';
import {
  type ClienteDetalle,
  getClienteDisplayName,
} from './types';
import './ClientesView.css';

export interface ClienteDetalleModalProps {
  open: boolean;
  clienteId: number | null;
  /** Name shown in the title while the client is still loading. */
  fallbackName?: string;
  onClose: () => void;
}

/**
 * Read-only client card (contact, KPIs, notes, order history and per-order detail),
 * reusable from any section that lists clients (e.g. Reportes).
 */
export function ClienteDetalleModal({
  open,
  clienteId,
  fallbackName,
  onClose,
}: ClienteDetalleModalProps) {
  const [detail, setDetail] = useState<ClienteDetalle | null>(null);
  const [pedidos, setPedidos] = useState<PedidoResumen[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedPedido, setSelectedPedido] = useState<PedidoResumen | null>(null);

  useEffect(() => {
    setSelectedPedido(null);
    if (!open || clienteId === null) {
      setDetail(null);
      setPedidos([]);
      setError(null);
      return;
    }

    const controller = new AbortController();
    setDetail(null);
    setPedidos([]);
    setLoading(true);
    setError(null);

    Promise.all([
      obtenerCliente(clienteId, controller.signal),
      listarPedidosPorCliente(clienteId, controller.signal),
    ])
      .then(([clienteDetail, clienteOrders]) => {
        setDetail(clienteDetail);
        setPedidos(clienteOrders);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setError(extractHumanErrorMessage(err, 'No se pudo cargar el detalle del cliente.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [open, clienteId]);

  const title = detail ? getClienteDisplayName(detail) : fallbackName || 'Cliente';

  const metaParts: string[] = [];
  if (detail?.nombreCompleto && detail.apodo) {
    metaParts.push(`Apodo: ${detail.apodo}`);
  }
  if (detail?.whatsapp) {
    metaParts.push(detail.whatsapp);
  }
  if (detail?.instagram) {
    metaParts.push(detail.instagram);
  }

  return (
    <>
      <ModalDialog
        open={open}
        title={title}
        size="lg"
        disableClose={selectedPedido !== null}
        headerContent={
          detail ? (
            <span className="spiro-secondary-meta" style={{ marginTop: 0 }}>
              {metaParts.length > 0 ? metaParts.join(' · ') : 'Sin datos de contacto'}
            </span>
          ) : undefined
        }
        onClose={onClose}
      >
        <div className="spiro-modal-body">
          {loading ? (
            <DetailSkeleton kpiCount={2} rows={3} label="Cargando detalle del cliente..." />
          ) : error ? (
            <div className="spiro-alert" role="alert">
              {error}
            </div>
          ) : detail ? (
            <>
              <div className="spiro-kpi-row">
                <div className="spiro-kpi-box">
                  <span className="spiro-kpi-label">Pedidos realizados</span>
                  <span className="spiro-kpi-value">{detail.cantidadPedidos}</span>
                </div>
                <div className="spiro-kpi-box">
                  <span className="spiro-kpi-label">Total histórico</span>
                  <span className="spiro-kpi-value">{formatMoney(detail.totalGastado)}</span>
                </div>
              </div>

              {detail.notas && (
                <p className="spiro-detail-notes">
                  <strong>Notas:</strong> <span>{detail.notas}</span>
                </p>
              )}

              <div className="spiro-historial-header">
                <h3 className="spiro-section-subtitle" style={{ margin: 0 }}>
                  Historial de pedidos
                </h3>
                {pedidos.length > 0 && (
                  <span className="spiro-secondary-meta" style={{ marginTop: 0 }}>
                    Tocá un pedido para ver productos y pagos
                  </span>
                )}
              </div>
              {pedidos.length === 0 ? (
                <p className="spiro-secondary-meta">
                  Este cliente todavía no tiene pedidos registrados.
                </p>
              ) : (
                <div className="spiro-table-wrap">
                  <table className="spiro-table">
                    <thead>
                      <tr>
                        <th className="num">#</th>
                        <th className="num">Entrega est.</th>
                        <th>Estado</th>
                        <th className="num">Total</th>
                        <th className="actions-col"><span className="sr-only">Acciones</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      {pedidos.map((pedido) => {
                        const displayNum = pedido.numeroPedido ?? pedido.id;
                        return (
                          <tr
                            key={pedido.id}
                            className="spiro-cliente-pedido-row"
                            onClick={() => setSelectedPedido(pedido)}
                          >
                            <td className="num">
                              <strong>#{displayNum}</strong>
                            </td>
                            <td className="num">{formatDateShort(pedido.fechaEstimada)}</td>
                            <td>
                              <StatusBadge status={pedido.estado} />
                            </td>
                            <td className="num">{formatMoney(pedido.montoTotal)}</td>
                            <td className="actions-col">
                              <button
                                type="button"
                                className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                                aria-label={`Ver detalle del pedido #${displayNum}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSelectedPedido(pedido);
                                }}
                              >
                                Ver
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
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

      <ClientePedidoDetalleModal
        open={selectedPedido !== null}
        pedidoResumen={selectedPedido}
        onClose={() => setSelectedPedido(null)}
      />
    </>
  );
}
