import { type ReactNode, useEffect, useState } from 'react';
import { ApiError } from '../../shared/api/client';
import { ModalDialog } from '../../shared/components/ModalDialog';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { extractHumanErrorMessage, formatMoney } from '../../shared/utils/formatters';
import { buildPedidoUpdatePayload } from './pedidoHelpers';
import { actualizarPedido, cancelarPedido, registrarPago } from './pedidosApi';
import type { MedioPagoIndividual, PedidoDetalle } from './types';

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

  useEffect(() => {
    if (open) {
      setSelectedAction(initialAction ?? null);
      setMontoRaw('');
      setMedioPago('TRANSFERENCIA');
      setMotivo('');
      setError(null);
      setBusy(false);
    }
  }, [open, pedido?.id, initialAction]);

  if (!pedido) {
    return null;
  }

  const tieneSaldo =
    pedido.montoTotal !== null &&
    pedido.saldoPendiente !== null &&
    pedido.saldoPendiente > 0;

  const options: StateOption[] = [];

  if (pedido.estado === 'SOLICITADO') {
    options.push({
      key: 'abono-sena',
      title: 'Abonó seña → Pendiente de impresión',
      desc:
        pedido.montoTotal !== null
          ? `Registra la seña (50% sugerido: ${formatMoney(pedido.montoTotal * 0.5)}) y lo pasa a Pendiente de impresión.`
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
      const suggested =
        pedido.montoTotal !== null && pedido.montoTotal > 0
          ? String(Number((pedido.montoTotal * 0.5).toFixed(2)))
          : '';
      setMontoRaw(suggested);
    } else {
      setMontoRaw('');
    }
  };

  const senaNum = Number(montoRaw);
  const senaExceedsTotal =
    selectedAction === 'abono-sena' &&
    pedido.montoTotal !== null &&
    montoRaw.trim() !== '' &&
    !Number.isNaN(senaNum) &&
    senaNum > pedido.montoTotal;
  const senaUnderHalf =
    selectedAction === 'abono-sena' &&
    pedido.montoTotal !== null &&
    montoRaw.trim() !== '' &&
    !Number.isNaN(senaNum) &&
    senaNum > 0 &&
    senaNum < pedido.montoTotal * 0.5;

  const updateOrderRetrying422 = async (
    baseDetail: PedidoDetalle,
    overrides: Parameters<typeof buildPedidoUpdatePayload>[1],
  ): Promise<PedidoDetalle> => {
    let payload = buildPedidoUpdatePayload(baseDetail, overrides);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await actualizarPedido(baseDetail.id, payload);
      } catch (err: unknown) {
        if (err instanceof ApiError && err.confirmationField) {
          payload = {
            ...payload,
            [err.confirmationField]: true,
          };
          continue;
        }
        throw err;
      }
    }
    return actualizarPedido(baseDetail.id, payload);
  };

  const handleConfirm = async () => {
    if (!selectedAction) {
      return;
    }
    setError(null);
    const trimmedMotivo = motivo.trim();

    if (selectedAction === 'abono-sena') {
      if (!montoRaw.trim() || Number.isNaN(senaNum) || senaNum <= 0) {
        setError('Ingresá un monto de seña mayor a cero.');
        return;
      }
      if (pedido.montoTotal !== null && senaNum > pedido.montoTotal) {
        setError(
          `La seña no puede superar el total del pedido (${formatMoney(pedido.montoTotal)}).`,
        );
        return;
      }
      setBusy(true);
      try {
        await registrarPago(pedido.id, {
          tipo: 'SENA',
          monto: senaNum,
          medioPago,
        });
        const nextTotalPaid = pedido.montoPagado + senaNum;
        const needsSenaExc =
          pedido.montoTotal === null || nextTotalPaid < pedido.montoTotal * 0.5;
        const snapshot: PedidoDetalle = {
          ...pedido,
          montoPagado: nextTotalPaid,
          montoSena: (pedido.montoSena ?? 0) + senaNum,
        };
        const updated = await updateOrderRetrying422(snapshot, {
          estado: 'PENDIENTE_IMPRESION',
          promoteSolicitadoItems: true,
          excepcionSena: needsSenaExc || pedido.excepcionSena,
          ...(needsSenaExc
            ? {
                notasExcepcion:
                  trimmedMotivo || 'Seña menor al 50% confirmada al pasar a impresión.',
              }
            : {}),
        });
        onUpdated(
          updated,
          `Seña registrada en #${pedido.numeroPedido}. Pasó a Pendiente de impresión.`,
        );
      } catch (err: unknown) {
        setError(extractHumanErrorMessage(err, 'No se pudo registrar la seña.'));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (selectedAction === 'abono-total') {
      const monto = pedido.saldoPendiente ?? 0;
      if (monto <= 0) {
        return;
      }
      const eraSolicitado = pedido.estado === 'SOLICITADO';
      setBusy(true);
      try {
        const pagoRes = await registrarPago(pedido.id, {
          tipo: pedido.montoPagado === 0 ? 'TOTAL' : 'SALDO',
          monto,
          medioPago,
        });
        const snapshot: PedidoDetalle = {
          ...pedido,
          montoPagado: pagoRes.pedidoMontoPagado,
          saldoPendiente: pagoRes.pedidoSaldoPendiente,
          medioPago: pagoRes.pedidoMedioPago,
          fechaSaldado: pagoRes.pedidoFechaSaldado,
        };
        if (eraSolicitado) {
          const updated = await updateOrderRetrying422(snapshot, {
            estado: 'PENDIENTE_IMPRESION',
            promoteSolicitadoItems: true,
          });
          onUpdated(
            updated,
            `Pedido #${pedido.numeroPedido} saldado y pasado a Pendiente de impresión.`,
          );
        } else {
          onUpdated(snapshot, `Pedido #${pedido.numeroPedido} saldado por completo.`);
        }
      } catch (err: unknown) {
        setError(extractHumanErrorMessage(err, 'No se pudo registrar el pago total.'));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (selectedAction === 'pasar-pendiente') {
      setBusy(true);
      try {
        const updated = await updateOrderRetrying422(pedido, {
          estado: 'PENDIENTE_IMPRESION',
          promoteSolicitadoItems: true,
          excepcionSena: true,
          notasExcepcion: trimmedMotivo || 'Pasado a impresión sin seña confirmado.',
        });
        onUpdated(
          updated,
          `Pedido #${pedido.numeroPedido} pasado a Pendiente de impresión (con excepción).`,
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
        const updated = await updateOrderRetrying422(pedido, {
          estado: 'REALIZADO',
          setAllActiveItemsRealizado: true,
        });
        onUpdated(updated, `Pedido #${pedido.numeroPedido} marcado como Realizado.`);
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
        const updated = await updateOrderRetrying422(pedido, {
          estado: 'PENDIENTE_IMPRESION',
          revertRealizadoItemsToPendiente: true,
        });
        onUpdated(updated, `Pedido #${pedido.numeroPedido} volvió a Pendiente de impresión.`);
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

  const headerContent = (
    <>
      <div className="spiro-modal-head-title-row">
        <span className="spiro-modal-head-client">{pedido.clienteDisplay}</span>
        <StatusBadge status={pedido.estado} />
      </div>
      <div className="spiro-modal-head-meta">
        Total: {formatMoney(pedido.montoTotal)} · Pagado: {formatMoney(pedido.montoPagado)} · Saldo:{' '}
        {formatMoney(pedido.saldoPendiente)}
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
        text: `La seña ingresada (${formatMoney(senaNum)}) es menor al 50% sugerido (${formatMoney(pedido.montoTotal * 0.5)}). ¿Seguro que deseás pasarlo a impresión como excepción?`,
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
    step2Alert = {
      variant: 'warn',
      text: `El pedido #${pedido.numeroPedido} todavía no tiene seña abonada.`,
    };
    step2Text = '¿Seguro que deseás pasarlo a Pendiente de impresión sin registrar seña?';
    step2ConfirmLabel = 'Sí, pasar a pendiente';
    step2BtnClass = 'spiro-btn spiro-btn--gold';
    showMotivoField = true;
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
    <ModalDialog
      open={open}
      size="lg"
      title={`Cambiar estado — Pedido #${pedido.numeroPedido}`}
      headerContent={headerContent}
      onClose={onClose}
    >
      <div className="spiro-modal-body">
        {error && (
          <div className="spiro-alert" role="alert">
            {error}
          </div>
        )}
        {senaExceedsTotal && (
          <div className="spiro-alert" role="alert">
            La seña no puede superar el total del pedido ({formatMoney(pedido.montoTotal)}).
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
                      max={pedido.montoTotal !== null && pedido.montoTotal > 0 ? pedido.montoTotal : undefined}
                      step="0.01"
                      value={montoRaw}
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
                  onChange={(e) => setMotivo(e.target.value)}
                />
              </div>
            )}
          </div>
        )}
      </div>

      <div className="spiro-modal-actions">
        {selectedAction === null ? (
          <button type="button" className="spiro-btn spiro-btn--neutral" onClick={onClose}>
            Cerrar
          </button>
        ) : (
          <>
            <button
              type="button"
              className="spiro-btn spiro-btn--neutral"
              disabled={busy}
              onClick={() => {
                if (initialAction && pedido.estado === 'ENTREGADO') {
                  onClose();
                  return;
                }
                setSelectedAction(null);
                setError(null);
              }}
            >
              {initialAction && pedido.estado === 'ENTREGADO' ? 'Cancelar' : 'Volver'}
            </button>
            <button
              type="button"
              className={step2BtnClass}
              disabled={busy || senaExceedsTotal}
              onClick={() => void handleConfirm()}
            >
              {busy ? 'Procesando...' : step2ConfirmLabel}
            </button>
          </>
        )}
      </div>
    </ModalDialog>
  );
}
