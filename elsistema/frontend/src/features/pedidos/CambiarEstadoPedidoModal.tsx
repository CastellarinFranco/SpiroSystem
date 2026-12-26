import { type ReactNode, useEffect, useState } from 'react';
import { ApiError } from '../../shared/api/client';
import { ModalDialog } from '../../shared/components/ModalDialog';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { extractHumanErrorMessage, formatMoney } from '../../shared/utils/formatters';
import { ExceptionConfirmModal } from './ExceptionConfirmModal';
import {
  buildPedidoUpdatePayload,
  ceilHalfMoney,
  isBelowHalfDeposit,
  mergeExceptionNotes,
  roundMoney,
} from './pedidoHelpers';
import { actualizarPedido, cancelarPedido, registrarPago } from './pedidosApi';
import type { MedioPagoIndividual, PedidoDetalle, PedidoRequest } from './types';

export interface CambiarEstadoPedidoModalProps {
  open: boolean;
  pedido: PedidoDetalle | null;
  initialAction?: PedidoTransitionAction | null;
  onClose: () => void;
  onUpdated: (updated: PedidoDetalle, message: string) => void;
}

type ActionKey =
  | 'abono-sena'
  | 'abono-total'
  | 'pasar-pendiente'
  | 'realizado'
  | 'volver-pendiente'
  | 'cancelar';

export type PedidoTransitionAction = ActionKey;

interface StateOption {
  key: ActionKey;
  title: string;
  desc: string;
  badge: ReactNode;
  disabled?: boolean;
  danger?: boolean;
}

interface PendingOrderException {
  field: 'excepcionSena' | 'excepcionPlazo' | 'excepcionEntrega';
  message: string;
  payload: PedidoRequest;
  successMessage: string;
}

/**
 * 2-step wide modal for order progress transitions (without delivery; cancel blocked on REALIZADO).
 */
export function CambiarEstadoPedidoModal({
  open,
  pedido,
  initialAction = null,
  onClose,
  onUpdated,
}: CambiarEstadoPedidoModalProps) {
  const [selectedAction, setSelectedAction] = useState<ActionKey | null>(null);
  const [montoRaw, setMontoRaw] = useState('');
  const [medioPago, setMedioPago] = useState<MedioPagoIndividual>('TRANSFERENCIA');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recordedSnapshot, setRecordedSnapshot] = useState<PedidoDetalle | null>(null);
  const [pendingException, setPendingException] = useState<PendingOrderException | null>(null);

  useEffect(() => {
    if (open) {
      setSelectedAction(initialAction ?? null);
      setMontoRaw('');
      setMedioPago('TRANSFERENCIA');
      setMotivo('');
      setError(null);
      setBusy(false);
      setRecordedSnapshot(null);
      setPendingException(null);
    }
  }, [open, pedido?.id, initialAction]);

  if (!pedido) {
    return null;
  }

  const tieneSaldo =
    pedido.montoTotal !== null &&
    pedido.saldoPendiente !== null &&
    pedido.saldoPendiente > 0;
  const alreadyPaid =
    pedido.montoTotal !== null &&
    pedido.saldoPendiente !== null &&
    pedido.saldoPendiente <= 0;
  const maxSenaAllowed =
    pedido.saldoPendiente !== null ? pedido.saldoPendiente : pedido.montoTotal;

  const options: StateOption[] = [];

  if (pedido.estado === 'SOLICITADO') {
    if (alreadyPaid) {
      options.push({
        key: 'pasar-pendiente',
        title: 'Pasar a Pendiente de impresión',
        desc: 'El pedido ya está saldado. Pasará directamente a la cola de impresión.',
        badge: <StatusBadge status="PENDIENTE_IMPRESION" />,
      });
    } else {
      options.push({
        key: 'abono-sena',
        title: 'Abonó seña → Pendiente de impresión',
        desc:
          pedido.montoTotal !== null
            ? `Registra la seña (50% sugerido: ${formatMoney(ceilHalfMoney(pedido.montoTotal))}) y lo pasa a Pendiente de impresión.`
            : 'Registra la seña inicial y lo pasa a Pendiente de impresión.',
        badge: <StatusBadge status="PENDIENTE_IMPRESION" />,
      });
      options.push({
        key: 'abono-total',
        title: 'Abonó total → Pendiente de impresión',
        desc: tieneSaldo
          ? `Salda el 100% (${formatMoney(pedido.saldoPendiente)}) y lo pasa a Pendiente de impresión (falta imprimir).`
          : 'Definí el precio del pedido en Editar para habilitar Abonó total.',
        badge: <StatusBadge status="PENDIENTE_IMPRESION" />,
        disabled: !tieneSaldo,
      });
      options.push({
        key: 'pasar-pendiente',
        title: 'Pasar a Pendiente de impresión (sin seña)',
        desc: 'Para casos de excepción (ej. familiar o conocido) donde imprimimos sin seña previa.',
        badge: <span className="spiro-status-badge spiro-status-badge--warn">Excepción</span>,
      });
    }
  } else if (pedido.estado === 'PENDIENTE_IMPRESION') {
    options.push({
      key: 'realizado',
      title: 'Marcar como Realizado (ya impreso)',
      desc: 'Ya terminamos de imprimirlo. Puede seguir con saldo pendiente o pendiente de entrega.',
      badge: <StatusBadge status="REALIZADO" />,
    });
    if (tieneSaldo) {
      options.push({
        key: 'abono-total',
        title: 'Abonó total',
        desc: `Registra el saldo restante (${formatMoney(pedido.saldoPendiente)}) y deja el pedido saldado.`,
        badge: <span className="spiro-status-badge spiro-status-badge--ok">Saldar</span>,
      });
    }
  } else if (pedido.estado === 'REALIZADO') {
    if (tieneSaldo) {
      options.push({
        key: 'abono-total',
        title: 'Abonó total',
        desc: `Registra el saldo restante (${formatMoney(pedido.saldoPendiente)}) y deja el pedido saldado, listo para entregar.`,
        badge: <span className="spiro-status-badge spiro-status-badge--ok">Saldar</span>,
      });
    }
    options.push({
      key: 'volver-pendiente',
      title: 'Volver a Pendiente de impresión',
      desc: 'Si hubo que reimprimir alguna pieza antes de entregar.',
      badge: <StatusBadge status="PENDIENTE_IMPRESION" />,
    });
  } else if (pedido.estado === 'ENTREGADO' && tieneSaldo) {
    options.push({
      key: 'abono-total',
      title: 'Abonó total',
      desc: `Registra el saldo restante (${formatMoney(pedido.saldoPendiente)}) y deja el pedido saldado.`,
      badge: <span className="spiro-status-badge spiro-status-badge--ok">Saldar</span>,
    });
  }

  // Only SOLICITADO and PENDIENTE_IMPRESION allow cancelling; REALIZADO orders cannot be cancelled.
  if (pedido.estado === 'SOLICITADO' || pedido.estado === 'PENDIENTE_IMPRESION') {
    options.push({
      key: 'cancelar',
      title: 'Cancelar pedido',
      desc: 'Marca el pedido y sus productos como Cancelado.',
      badge: <StatusBadge status="CANCELADO" />,
      danger: true,
    });
  }

  const pickOption = (key: ActionKey) => {
    setSelectedAction(key);
    setError(null);
    setMotivo('');
    setMedioPago('TRANSFERENCIA');
    if (key === 'abono-sena') {
      let suggested = '';
      if (pedido.montoTotal !== null && pedido.montoTotal > 0) {
        const remainingToHalf = roundMoney(ceilHalfMoney(pedido.montoTotal) - pedido.montoPagado);
        const cap = maxSenaAllowed ?? pedido.montoTotal;
        const val = remainingToHalf > 0 ? Math.min(cap, remainingToHalf) : cap;
        suggested = val > 0 ? String(roundMoney(val)) : '';
      }
      setMontoRaw(suggested);
    } else {
      setMontoRaw('');
    }
  };

  const senaNum = Number(montoRaw);
  const senaExceedsLimit =
    selectedAction === 'abono-sena' &&
    maxSenaAllowed !== null &&
    montoRaw.trim() !== '' &&
    !Number.isNaN(senaNum) &&
    roundMoney(senaNum) > roundMoney(maxSenaAllowed);
  const totalWithNewSena = roundMoney(pedido.montoPagado + (Number.isNaN(senaNum) ? 0 : senaNum));
  const senaUnderHalf =
    selectedAction === 'abono-sena' &&
    pedido.montoTotal !== null &&
    montoRaw.trim() !== '' &&
    !Number.isNaN(senaNum) &&
    senaNum > 0 &&
    isBelowHalfDeposit(totalWithNewSena, pedido.montoTotal);

  const submitOrderPayload = async (
    orderId: number,
    payload: PedidoRequest,
    successMessage: string,
  ): Promise<void> => {
    try {
      const updated = await actualizarPedido(orderId, payload);
      setPendingException(null);
      onUpdated(updated, successMessage);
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
            'Confirmá si deseás aplicar una excepción manual para continuar.',
          ),
          payload,
          successMessage,
        });
        return;
      }
      setPendingException(null);
      throw err;
    }
  };

  const executeOrderUpdate = async (
    baseDetail: PedidoDetalle,
    overrides: Parameters<typeof buildPedidoUpdatePayload>[1],
    successMessage: string,
  ): Promise<void> => {
    const payload = buildPedidoUpdatePayload(baseDetail, overrides);
    await submitOrderPayload(baseDetail.id, payload, successMessage);
  };

  const handleSafeClose = () => {
    if (recordedSnapshot !== null) {
      onUpdated(recordedSnapshot, `Pago registrado en #${pedido.numeroPedido}.`);
      return;
    }
    onClose();
  };

  const handleConfirmException = async (notasExc: string | null) => {
    if (!pendingException || busy) {
      return;
    }
    const mergedNotes = mergeExceptionNotes(pendingException.payload.notasExcepcion, notasExc);
    const nextPayload: PedidoRequest = {
      ...pendingException.payload,
      [pendingException.field]: true,
      ...(mergedNotes ? { notasExcepcion: mergedNotes } : {}),
    };
    const successMessage = pendingException.successMessage;
    setBusy(true);
    setError(null);
    try {
      await submitOrderPayload(pedido.id, nextPayload, successMessage);
    } catch (err: unknown) {
      setError(extractHumanErrorMessage(err, 'No se pudo completar el cambio de estado.'));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (!selectedAction || busy) {
      return;
    }
    setError(null);
    const trimmedMotivo = motivo.trim();

    if (selectedAction === 'abono-sena') {
      const roundedSena = roundMoney(senaNum);
      if (recordedSnapshot === null) {
        if (
          !montoRaw.trim() ||
          !/^\d+(\.\d{1,2})?$/.test(montoRaw.trim()) ||
          Number.isNaN(roundedSena) ||
          roundedSena <= 0
        ) {
          setError('Ingresá un monto de seña mayor a cero con hasta 2 decimales.');
          return;
        }
        if (maxSenaAllowed !== null && roundedSena > roundMoney(maxSenaAllowed)) {
          setError(
            pedido.saldoPendiente !== null
              ? `La seña no puede superar el saldo pendiente del pedido (${formatMoney(pedido.saldoPendiente)}).`
              : `La seña no puede superar el total del pedido (${formatMoney(pedido.montoTotal)}).`,
          );
          return;
        }
      }
      setBusy(true);
      let snapshot = recordedSnapshot;
      try {
        if (snapshot === null) {
          const pagoRes = await registrarPago(pedido.id, {
            tipo: 'SENA',
            monto: roundedSena,
            medioPago,
          });
          snapshot = {
            ...pedido,
            montoPagado: pagoRes.pedidoMontoPagado,
            montoSena: roundMoney((pedido.montoSena ?? 0) + roundedSena),
            fechaSenado: pedido.fechaSenado ?? pagoRes.fechaPago,
            saldoPendiente: pagoRes.pedidoSaldoPendiente,
            medioPago: pagoRes.pedidoMedioPago,
            fechaSaldado: pagoRes.pedidoFechaSaldado,
          };
          setRecordedSnapshot(snapshot);
        }

        const needsSenaExc =
          snapshot.montoTotal === null ||
          isBelowHalfDeposit(snapshot.montoPagado, snapshot.montoTotal);
        await executeOrderUpdate(
          snapshot,
          {
            estado: 'PENDIENTE_IMPRESION',
            promoteSolicitadoItems: true,
            ...(needsSenaExc
              ? {
                  excepcionSena: true,
                  notasExcepcion: mergeExceptionNotes(
                    snapshot.notasExcepcion,
                    trimmedMotivo || 'Seña menor al 50% confirmada al pasar a impresión.',
                  ),
                }
              : {}),
          },
          `Seña registrada en #${pedido.numeroPedido}. Pasó a Pendiente de impresión.`,
        );
      } catch (err: unknown) {
        setError(
          snapshot !== null
            ? `La seña quedó registrada, pero no se pudo actualizar el estado del pedido. ${extractHumanErrorMessage(err, 'Podés reintentar el cambio de estado.')}`
            : extractHumanErrorMessage(err, 'No se pudo registrar la seña.'),
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    if (selectedAction === 'abono-total') {
      const monto = pedido.saldoPendiente ?? 0;
      if (recordedSnapshot === null && monto <= 0) {
        return;
      }
      const eraSolicitado = pedido.estado === 'SOLICITADO';
      setBusy(true);
      let snapshot = recordedSnapshot;
      try {
        if (snapshot === null) {
          const pagoRes = await registrarPago(pedido.id, {
            tipo: pedido.montoPagado === 0 ? 'TOTAL' : 'SALDO',
            monto,
            medioPago,
          });
          snapshot = {
            ...pedido,
            montoPagado: pagoRes.pedidoMontoPagado,
            saldoPendiente: pagoRes.pedidoSaldoPendiente,
            medioPago: pagoRes.pedidoMedioPago,
            fechaSaldado: pagoRes.pedidoFechaSaldado,
          };
          if (!eraSolicitado) {
            onUpdated(snapshot, `Pedido #${pedido.numeroPedido} saldado por completo.`);
            return;
          }
          setRecordedSnapshot(snapshot);
        }

        await executeOrderUpdate(
          snapshot,
          {
            estado: 'PENDIENTE_IMPRESION',
            promoteSolicitadoItems: true,
          },
          `Pedido #${pedido.numeroPedido} saldado y pasado a Pendiente de impresión.`,
        );
      } catch (err: unknown) {
        setError(
          snapshot !== null
            ? `El pago total quedó registrado, pero no se pudo actualizar el estado del pedido. ${extractHumanErrorMessage(err, 'Podés reintentar el cambio de estado.')}`
            : extractHumanErrorMessage(err, 'No se pudo registrar el pago total.'),
        );
      } finally {
        setBusy(false);
      }
      return;
    }

    if (selectedAction === 'pasar-pendiente') {
      setBusy(true);
      try {
        await executeOrderUpdate(
          pedido,
          alreadyPaid
            ? {
                estado: 'PENDIENTE_IMPRESION',
                promoteSolicitadoItems: true,
              }
            : {
                estado: 'PENDIENTE_IMPRESION',
                promoteSolicitadoItems: true,
                excepcionSena: true,
                notasExcepcion: mergeExceptionNotes(
                  pedido.notasExcepcion,
                  trimmedMotivo || 'Pasado a impresión sin seña confirmado.',
                ),
              },
          alreadyPaid
            ? `Pedido #${pedido.numeroPedido} pasado a Pendiente de impresión.`
            : `Pedido #${pedido.numeroPedido} pasado a Pendiente de impresión (con excepción).`,
        );
      } catch (err: unknown) {
        setError(extractHumanErrorMessage(err, 'No se pudo cambiar el estado del pedido.'));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (selectedAction === 'realizado') {
      setBusy(true);
      try {
        await executeOrderUpdate(
          pedido,
          {
            estado: 'REALIZADO',
            setAllActiveItemsRealizado: true,
          },
          `Pedido #${pedido.numeroPedido} marcado como Realizado.`,
        );
      } catch (err: unknown) {
        setError(extractHumanErrorMessage(err, 'No se pudo marcar como Realizado.'));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (selectedAction === 'volver-pendiente') {
      setBusy(true);
      try {
        await executeOrderUpdate(
          pedido,
          {
            estado: 'PENDIENTE_IMPRESION',
            revertRealizadoItemsToPendiente: true,
          },
          `Pedido #${pedido.numeroPedido} volvió a Pendiente de impresión.`,
        );
      } catch (err: unknown) {
        setError(extractHumanErrorMessage(err, 'No se pudo volver a Pendiente de impresión.'));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (selectedAction === 'cancelar') {
      setBusy(true);
      try {
        const updated = await cancelarPedido(pedido.id);
        onUpdated(updated, `Pedido #${pedido.numeroPedido} cancelado.`);
      } catch (err: unknown) {
        setError(extractHumanErrorMessage(err, 'No se pudo cancelar el pedido.'));
      } finally {
        setBusy(false);
      }
    }
  };

  const currentPedido = recordedSnapshot ?? pedido;
  const headerContent = (
    <>
      <div className="spiro-modal-head-title-row">
        <span className="spiro-modal-head-client">{currentPedido.clienteDisplay}</span>
        <StatusBadge status={currentPedido.estado} />
      </div>
      <div className="spiro-modal-head-meta">
        Total: {formatMoney(currentPedido.montoTotal)} · Pagado: {formatMoney(currentPedido.montoPagado)} · Saldo:{' '}
        {formatMoney(currentPedido.saldoPendiente)}
      </div>
    </>
  );

  // Step 2 metadata
  let step2Alert: { variant: 'warn' | 'danger'; text: string } | null = null;
  let step2Text = '';
  let step2ConfirmLabel = 'Confirmar';
  let step2BtnClass = 'spiro-btn spiro-btn--wine';
  let showPaymentFields = false;
  let showMotivoField = false;

  if (selectedAction === 'abono-sena') {
    step2Text = `Ingresá la seña abonada para el pedido #${pedido.numeroPedido}. Al confirmar pasará automáticamente a Pendiente de impresión.`;
    step2ConfirmLabel = 'Confirmar seña';
    step2BtnClass = 'spiro-btn spiro-btn--gold';
    showPaymentFields = true;
    if (pedido.montoTotal === null) {
      step2Alert = {
        variant: 'warn',
        text: 'Este pedido está A cotizar (sin total definido). Se aplicará excepción de seña al pasarlo a impresión.',
      };
      showMotivoField = true;
    } else if (senaUnderHalf) {
      step2Alert = {
        variant: 'warn',
        text: `El monto acumulado (${formatMoney(totalWithNewSena)}) es menor al 50% sugerido (${formatMoney(ceilHalfMoney(pedido.montoTotal))}). ¿Seguro que deseás pasarlo a impresión como excepción?`,
      };
      showMotivoField = true;
    }
  } else if (selectedAction === 'abono-total') {
    step2Text =
      pedido.estado === 'SOLICITADO'
        ? `¿Confirmás que el cliente abonó el total de ${formatMoney(pedido.saldoPendiente)}? El pedido quedará saldado y pasará automáticamente a Pendiente de impresión.`
        : `¿Confirmás que el cliente abonó el saldo restante de ${formatMoney(pedido.saldoPendiente)} para dejar el pedido saldado?`;
    step2ConfirmLabel = 'Confirmar pago total';
    showPaymentFields = true;
  } else if (selectedAction === 'pasar-pendiente') {
    if (alreadyPaid) {
      step2Text = `El pedido #${pedido.numeroPedido} ya está saldado. ¿Pasarlo directamente a Pendiente de impresión?`;
      step2ConfirmLabel = 'Sí, pasar a pendiente';
    } else {
      step2Alert = {
        variant: 'warn',
        text: `El pedido #${pedido.numeroPedido} todavía no tiene seña abonada.`,
      };
      step2Text = '¿Seguro que deseás pasarlo a Pendiente de impresión sin registrar seña?';
      step2ConfirmLabel = 'Sí, pasar a pendiente';
      step2BtnClass = 'spiro-btn spiro-btn--gold';
      showMotivoField = true;
    }
  } else if (selectedAction === 'realizado') {
    step2Text = `¿Confirmás que el pedido #${pedido.numeroPedido} ya está impreso y pasa a Realizado? Después podrás tildar "Entregado" cuando se retire.`;
    step2ConfirmLabel = 'Confirmar realizado';
  } else if (selectedAction === 'volver-pendiente') {
    step2Text = `¿Querés volver el pedido #${pedido.numeroPedido} a Pendiente de impresión?`;
    step2ConfirmLabel = 'Sí, volver a pendiente';
  } else if (selectedAction === 'cancelar') {
    step2Alert = {
      variant: 'danger',
      text: `Esta acción cancelará el pedido #${pedido.numeroPedido} y todos sus productos activos.`,
    };
    step2Text = `¿Seguro que deseás cancelar el pedido #${pedido.numeroPedido}?`;
    step2ConfirmLabel = 'Sí, cancelar pedido';
    step2BtnClass = 'spiro-btn spiro-btn--danger';
  }

  return (
    <>
      <ModalDialog
        open={open && pendingException === null}
        size="lg"
        title={`Cambiar estado — Pedido #${pedido.numeroPedido}`}
        headerContent={headerContent}
        disableClose={busy}
        onClose={handleSafeClose}
      >
        <div className="spiro-modal-body">
          {error && (
            <div className="spiro-alert" role="alert">
              {error}
            </div>
          )}
          {senaExceedsLimit && (
            <div className="spiro-alert" role="alert">
              {pedido.saldoPendiente !== null
                ? `La seña no puede superar el saldo pendiente del pedido (${formatMoney(pedido.saldoPendiente)}).`
                : `La seña no puede superar el total del pedido (${formatMoney(pedido.montoTotal)}).`}
            </div>
          )}

          {selectedAction === null ? (
            <div>
              <p className="spiro-modal-section-label">Elegí una acción</p>
              <div className="spiro-state-option-list">
                {options.map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    className={`spiro-state-option-btn ${opt.danger ? 'spiro-state-option-btn--danger' : ''}`}
                    disabled={opt.disabled}
                    onClick={() => pickOption(opt.key)}
                  >
                    <span>
                      <span className="spiro-state-option-title">{opt.title}</span>
                      <span className="spiro-state-option-desc">{opt.desc}</span>
                    </span>
                    {opt.badge}
                  </button>
                ))}
              </div>
              {pedido.estado !== 'SOLICITADO' && (
                <p className="spiro-modal-hint-foot">
                  Para marcar que el pedido ya fue entregado al cliente y darlo por concluido, tildá
                  la casilla <strong>Entregado</strong> en la tabla de pedidos o en el panel de
                  detalle.
                </p>
              )}
            </div>
          ) : (
            <div>
              {step2Alert && (
                <div
                  className={`spiro-alert ${step2Alert.variant === 'warn' ? 'spiro-alert--warn' : ''}`}
                  role="status"
                >
                  {step2Alert.text}
                </div>
              )}

              <p style={{ margin: '0 0 var(--space-4)', fontSize: 'var(--text-base)', lineHeight: 1.5 }}>
                {step2Text}
              </p>

              {showPaymentFields && (
                <div className="spiro-modal-grid" style={{ marginBottom: 'var(--space-4)' }}>
                  {selectedAction === 'abono-sena' ? (
                    <div className="spiro-field">
                      <label htmlFor="ce-monto">Monto ($) *</label>
                      <input
                        id="ce-monto"
                        className="spiro-input"
                        type="number"
                        min="0.01"
                        max={maxSenaAllowed !== null && maxSenaAllowed > 0 ? maxSenaAllowed : undefined}
                        step="0.01"
                        value={montoRaw}
                        disabled={busy || recordedSnapshot !== null}
                        onChange={(e) => setMontoRaw(e.target.value)}
                      />
                    </div>
                  ) : (
                    <div className="spiro-field">
                      <label>Monto a saldar</label>
                      <div className="spiro-item-subtotal-box" style={{ justifyContent: 'flex-start' }}>
                        {formatMoney(pedido.saldoPendiente)}
                      </div>
                    </div>
                  )}

                  <div className="spiro-field">
                    <label htmlFor="ce-medio">Medio de pago *</label>
                    <select
                      id="ce-medio"
                      className="spiro-select"
                      value={medioPago}
                      disabled={busy || recordedSnapshot !== null}
                      onChange={(e) => setMedioPago(e.target.value as MedioPagoIndividual)}
                    >
                      <option value="TRANSFERENCIA">Transferencia</option>
                      <option value="EFECTIVO">Efectivo</option>
                    </select>
                  </div>
                </div>
              )}

              {showMotivoField && (
                <div className="spiro-field">
                  <label htmlFor="ce-motivo">Motivo de la excepción (opcional)</label>
                  <input
                    id="ce-motivo"
                    className="spiro-input"
                    type="text"
                    placeholder="Ej: Familiar / conocido, paga después"
                    value={motivo}
                    disabled={busy || recordedSnapshot !== null}
                    onChange={(e) => setMotivo(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="spiro-modal-actions">
          {selectedAction === null ? (
            <button type="button" className="spiro-btn spiro-btn--neutral" onClick={handleSafeClose}>
              Cerrar
            </button>
          ) : (
            <>
              <button
                type="button"
                className="spiro-btn spiro-btn--neutral"
                disabled={busy}
                onClick={() => {
                  if (recordedSnapshot !== null || (initialAction && pedido.estado === 'ENTREGADO')) {
                    handleSafeClose();
                    return;
                  }
                  setSelectedAction(null);
                  setError(null);
                }}
              >
                {recordedSnapshot !== null
                  ? 'Cerrar'
                  : initialAction && pedido.estado === 'ENTREGADO'
                    ? 'Cancelar'
                    : 'Volver'}
              </button>
              <button
                type="button"
                className={step2BtnClass}
                disabled={busy || senaExceedsLimit}
                onClick={() => void handleConfirm()}
              >
                {busy
                  ? 'Procesando...'
                  : recordedSnapshot !== null
                    ? 'Reintentar cambio de estado'
                    : step2ConfirmLabel}
              </button>
            </>
          )}
        </div>
      </ModalDialog>

      <ExceptionConfirmModal
        open={pendingException !== null}
        message={pendingException?.message ?? ''}
        busy={busy}
        onCancel={() => {
          setPendingException(null);
          if (recordedSnapshot !== null) {
            onUpdated(recordedSnapshot, `Pago registrado en #${pedido.numeroPedido}.`);
          }
        }}
        onConfirm={(notas) => void handleConfirmException(notas)}
      />
    </>
  );
}
