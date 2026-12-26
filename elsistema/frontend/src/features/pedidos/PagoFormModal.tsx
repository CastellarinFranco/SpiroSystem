import { type FormEvent, useEffect, useState } from 'react';
import { ApiError } from '../../shared/api/client';
import { ModalDialog } from '../../shared/components/ModalDialog';
import { extractHumanErrorMessage, formatMoney } from '../../shared/utils/formatters';
import { ExceptionConfirmModal } from './ExceptionConfirmModal';
import { buildPedidoUpdatePayload, ceilHalfMoney, mergeExceptionNotes, roundMoney } from './pedidoHelpers';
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
  const [recordedSnapshot, setRecordedSnapshot] = useState<PedidoDetalle | null>(null);
  const [pendingException, setPendingException] = useState<PendingPromotionException | null>(null);

  useEffect(() => {
    if (!open || !pedido) {
      return;
    }
    setError(null);
    setSubmitting(false);
    setRecordedSnapshot(null);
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
      setPendingException(null);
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
      setPendingException(null);
      setError(
        extractHumanErrorMessage(
          err,
          'Se registró el pago, pero no se pudo actualizar el estado del pedido.',
        ),
      );
    }
  };

  const handleSafeClose = () => {
    if (recordedSnapshot !== null) {
      onSaved(`Pago registrado en #${pedido.numeroPedido}.`);
      return;
    }
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setError(null);

    if (recordedSnapshot !== null) {
      setSubmitting(true);
      try {
        const promotionPayload = buildPedidoUpdatePayload(recordedSnapshot, {
          estado: 'PENDIENTE_IMPRESION',
          promoteSolicitadoItems: true,
        });
        await executePromotion(promotionPayload);
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const monto = roundMoney(Number(montoRaw));
    if (
      !montoRaw.trim() ||
      !/^\d+(\.\d{1,2})?$/.test(montoRaw.trim()) ||
      Number.isNaN(monto) ||
      monto <= 0
    ) {
      setError('Ingresá un monto mayor a cero con hasta 2 decimales.');
      return;
    }
    if (pedido.saldoPendiente !== null && monto > pedido.saldoPendiente) {
      setError(
        `El monto no puede superar el saldo pendiente del pedido (${formatMoney(pedido.saldoPendiente)}).`,
      );
      return;
    }
    if (
      tipo === 'TOTAL' &&
      pedido.saldoPendiente !== null &&
      pedido.saldoPendiente > 0 &&
      monto < roundMoney(pedido.saldoPendiente)
    ) {
      setError(
        `Para registrar un pago TOTAL el monto debe cubrir el saldo pendiente (${formatMoney(pedido.saldoPendiente)}).`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const pagoRes = await registrarPago(pedido.id, {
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
          montoPagado: pagoRes.pedidoMontoPagado,
          montoSena: tipo === 'SENA' ? roundMoney((pedido.montoSena ?? 0) + monto) : pedido.montoSena,
          fechaSenado: pedido.fechaSenado ?? (tipo === 'SENA' ? pagoRes.fechaPago : null),
          saldoPendiente: pagoRes.pedidoSaldoPendiente,
          medioPago: pagoRes.pedidoMedioPago,
          fechaSaldado: pagoRes.pedidoFechaSaldado,
        };
        setRecordedSnapshot(updatedSnapshot);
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
    if (!pendingException || submitting) {
      return;
    }
    setSubmitting(true);
    const mergedNotes = mergeExceptionNotes(pendingException.payload.notasExcepcion, notas);
    const nextPayload: PedidoRequest = {
      ...pendingException.payload,
      [pendingException.field]: true,
      ...(mergedNotes ? { notasExcepcion: mergedNotes } : {}),
    };
    try {
      await executePromotion(nextPayload);
    } finally {
      setSubmitting(false);
    }
  };

  const infoText =
    pedido.saldoPendiente !== null
      ? pedido.montoTotal !== null
        ? `Saldo pendiente actual: ${formatMoney(pedido.saldoPendiente)} · Seña sugerida (50%): ${formatMoney(ceilHalfMoney(pedido.montoTotal))}`
        : `Saldo pendiente actual: ${formatMoney(pedido.saldoPendiente)}`
      : 'Pedido a cotizar (sin monto total definido).';

  return (
    <>
      <ModalDialog
        open={open && pendingException === null}
        title={`Registrar pago — Pedido #${pedido.numeroPedido}`}
        size="sm"
        disableClose={submitting}
        onClose={handleSafeClose}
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
              <div className="spiro-alert spiro-alert--warn" role="status">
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
                  disabled={submitting || recordedSnapshot !== null}
                  onChange={(e) => {
                    const nextTipo = e.target.value as TipoPago;
                    setTipo(nextTipo);
                    if (
                      (nextTipo === 'TOTAL' || nextTipo === 'SALDO') &&
                      pedido.saldoPendiente !== null &&
                      pedido.saldoPendiente > 0
                    ) {
                      setMontoRaw(String(roundMoney(pedido.saldoPendiente)));
                    }
                  }}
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
                  disabled={submitting || recordedSnapshot !== null}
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
                  disabled={submitting || recordedSnapshot !== null}
                  onChange={(e) => setMontoRaw(e.target.value)}
                />
              </div>

              <div className="spiro-field spiro-field--full">
                <label htmlFor="pago-obs">Observación</label>
                <input
                  id="pago-obs"
                  className="spiro-input"
                  type="text"
                  maxLength={255}
                  placeholder="Opcional..."
                  value={observacion}
                  disabled={submitting || recordedSnapshot !== null}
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
              onClick={handleSafeClose}
            >
              {recordedSnapshot !== null ? 'Cerrar' : 'Cancelar'}
            </button>
            <button type="submit" className="spiro-btn spiro-btn--wine" disabled={submitting}>
              {submitting
                ? 'Guardando...'
                : recordedSnapshot !== null
                  ? 'Reintentar cambio de estado'
                  : 'Guardar pago'}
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
