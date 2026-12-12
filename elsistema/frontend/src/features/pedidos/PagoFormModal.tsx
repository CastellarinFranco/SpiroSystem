import { type FormEvent, useEffect, useState } from 'react';
import { ApiError } from '../../shared/api/client';
import { ModalDialog } from '../../shared/components/ModalDialog';
import { extractHumanErrorMessage, formatMoney } from '../../shared/utils/formatters';
import { ExceptionConfirmModal } from './ExceptionConfirmModal';
import { buildPedidoUpdatePayload } from './pedidoHelpers';
import { actualizarPedido, registrarPago } from './pedidosApi';
import type { MedioPagoIndividual, PedidoDetalle, PedidoRequest, TipoPago } from './types';

export interface PagoFormModalProps {
  open: boolean;
  pedido: PedidoDetalle | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}

interface PendingPromotionException {
  field: 'excepcionSena' | 'excepcionPlazo' | 'excepcionEntrega';
  message: string;
  payload: PedidoRequest;
}

/**
 * Registers an individual payment on an order and auto-promotes Solicitado orders on SENA/TOTAL.
 */
export function PagoFormModal({ open, pedido, onClose, onSaved }: PagoFormModalProps) {
  const [tipo, setTipo] = useState<TipoPago>('PARCIAL');
  const [medioPago, setMedioPago] = useState<MedioPagoIndividual>('TRANSFERENCIA');
  const [montoRaw, setMontoRaw] = useState('');
  const [observacion, setObservacion] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingException, setPendingException] = useState<PendingPromotionException | null>(null);

  useEffect(() => {
    if (!open || !pedido) {
      return;
    }
    setError(null);
    setSubmitting(false);
    setPendingException(null);
    const hasPendingBalance = pedido.saldoPendiente !== null && pedido.saldoPendiente > 0;
    if (pedido.estado === 'SOLICITADO') {
      setTipo('SENA');
      setMontoRaw('');
    } else if (pedido.estado === 'ENTREGADO' && hasPendingBalance) {
      setTipo(pedido.montoPagado === 0 ? 'TOTAL' : 'SALDO');
      setMontoRaw(String(pedido.saldoPendiente));
    } else {
      setTipo('PARCIAL');
      setMontoRaw('');
    }
    setMedioPago('TRANSFERENCIA');
    setObservacion('');
  }, [open, pedido]);

  if (!pedido) {
    return null;
  }

  const executePromotion = async (payload: PedidoRequest): Promise<void> => {
    try {
      await actualizarPedido(pedido.id, payload);
      onSaved(
        `Pago registrado en #${pedido.numeroPedido}. Pasó automáticamente a Pendiente de impresión.`,
      );
    } catch (err: unknown) {
      if (err instanceof ApiError && err.confirmationField) {
        const field = err.confirmationField as
          | 'excepcionSena'
          | 'excepcionPlazo'
          | 'excepcionEntrega';
        setPendingException({
          field,
          message: extractHumanErrorMessage(
            err,
            'Confirmá si deseás continuar con esta excepción.',
          ),
          payload,
        });
        return;
      }
      setError(
        extractHumanErrorMessage(
          err,
          'Se registró el pago, pero no se pudo actualizar el estado del pedido.',
        ),
      );
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const monto = Number(montoRaw);
    if (!montoRaw.trim() || Number.isNaN(monto) || monto <= 0) {
      setError('Ingresá un monto mayor a cero.');
      return;
    }
    if (pedido.saldoPendiente !== null && monto > pedido.saldoPendiente) {
      setError(
        `El monto no puede superar el saldo pendiente del pedido (${formatMoney(pedido.saldoPendiente)}).`,
      );
      return;
    }

    setSubmitting(true);
    try {
      await registrarPago(pedido.id, {
        tipo,
        monto,
        medioPago,
        observacion: observacion.trim() ? observacion.trim() : null,
      });

      const shouldPromote =
        pedido.estado === 'SOLICITADO' && (tipo === 'SENA' || tipo === 'TOTAL');
      if (shouldPromote) {
        const updatedSnapshot: PedidoDetalle = {
          ...pedido,
          montoPagado: pedido.montoPagado + monto,
          montoSena: tipo === 'SENA' ? (pedido.montoSena ?? 0) + monto : pedido.montoSena,
          saldoPendiente:
            pedido.montoTotal === null
              ? null
              : Math.max(0, pedido.montoTotal - (pedido.montoPagado + monto)),
        };
        const promotionPayload = buildPedidoUpdatePayload(updatedSnapshot, {
          estado: 'PENDIENTE_IMPRESION',
          promoteSolicitadoItems: true,
        });
        await executePromotion(promotionPayload);
        return;
      }

      onSaved(`Pago registrado en #${pedido.numeroPedido}.`);
    } catch (err: unknown) {
      setError(extractHumanErrorMessage(err, 'No se pudo registrar el pago.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmException = async (notas: string | null) => {
    if (!pendingException) {
      return;
    }
    setSubmitting(true);
    const nextPayload: PedidoRequest = {
      ...pendingException.payload,
      [pendingException.field]: true,
      ...(notas ? { notasExcepcion: notas } : {}),
    };
    setPendingException(null);
    try {
      await executePromotion(nextPayload);
    } finally {
      setSubmitting(false);
    }
  };

  const infoText =
    pedido.saldoPendiente !== null
      ? pedido.montoTotal !== null
        ? `Saldo pendiente actual: ${formatMoney(pedido.saldoPendiente)} · Seña sugerida (50%): ${formatMoney(pedido.montoTotal * 0.5)}`
        : `Saldo pendiente actual: ${formatMoney(pedido.saldoPendiente)}`
      : 'Pedido a cotizar (sin monto total definido).';

  return (
    <>
      <ModalDialog
        open={open && pendingException === null}
        title={`Registrar pago — Pedido #${pedido.numeroPedido}`}
        size="sm"
        onClose={onClose}
      >
        <form onSubmit={(event) => void handleSubmit(event)} noValidate>
          <div className="spiro-modal-body">
            {error && (
              <div className="spiro-alert" role="alert">
                {error}
              </div>
            )}

            <p className="spiro-secondary-meta" style={{ margin: '0 0 var(--space-3)' }}>
              {infoText}
            </p>

            {pedido.estado === 'SOLICITADO' && (
              <div className="spiro-alert spiro-alert--warn">
                Al registrar una seña o pago total, el pedido pasará automáticamente a{' '}
                <strong>Pendiente de impresión</strong>.
              </div>
            )}

            <div className="spiro-modal-grid">
              <div className="spiro-field">
                <label htmlFor="pago-tipo">Tipo</label>
                <select
                  id="pago-tipo"
                  className="spiro-select"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as TipoPago)}
                >
                  <option value="SENA">Seña</option>
                  <option value="PARCIAL">Parcial</option>
                  <option value="SALDO">Saldo</option>
                  <option value="TOTAL">Total</option>
                </select>
              </div>

              <div className="spiro-field">
                <label htmlFor="pago-medio">Medio de pago</label>
                <select
                  id="pago-medio"
                  className="spiro-select"
                  value={medioPago}
                  onChange={(e) => setMedioPago(e.target.value as MedioPagoIndividual)}
                >
                  <option value="TRANSFERENCIA">Transferencia</option>
                  <option value="EFECTIVO">Efectivo</option>
                </select>
              </div>

              <div className="spiro-field spiro-field--full">
                <label htmlFor="pago-monto">Monto ($) *</label>
                <input
                  id="pago-monto"
                  className="spiro-input"
                  type="number"
                  min="0.01"
                  max={pedido.saldoPendiente !== null ? pedido.saldoPendiente : undefined}
                  step="0.01"
                  placeholder="Ej: 10000"
                  value={montoRaw}
                  onChange={(e) => setMontoRaw(e.target.value)}
                />
              </div>

              <div className="spiro-field spiro-field--full">
                <label htmlFor="pago-obs">Observación</label>
                <input
                  id="pago-obs"
                  className="spiro-input"
                  type="text"
                  placeholder="Opcional..."
                  value={observacion}
                  onChange={(e) => setObservacion(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="spiro-modal-actions">
            <button
              type="button"
              className="spiro-btn spiro-btn--neutral"
              disabled={submitting}
              onClick={onClose}
            >
              Cancelar
            </button>
            <button type="submit" className="spiro-btn spiro-btn--wine" disabled={submitting}>
              {submitting ? 'Guardando...' : 'Guardar pago'}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ExceptionConfirmModal
        open={pendingException !== null}
        message={pendingException?.message ?? ''}
        busy={submitting}
        onCancel={() => {
          setPendingException(null);
          onSaved(`Pago registrado en #${pedido.numeroPedido}.`);
        }}
        onConfirm={(notas) => void handleConfirmException(notas)}
      />
    </>
  );
}
