import { useEffect, useState } from 'react';
import { ApiError } from '../../shared/api/client';
import { ModalDialog } from '../../shared/components/ModalDialog';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { extractHumanErrorMessage, formatMoney } from '../../shared/utils/formatters';
import { mergeExceptionNotes } from './pedidoHelpers';
import { entregarPedido } from './pedidosApi';
import type { PedidoDetalle } from './types';

export interface EntregarPedidoModalProps {
  open: boolean;
  pedido: PedidoDetalle | null;
  onClose: () => void;
  onDelivered: (updated: PedidoDetalle, message: string) => void;
}

const ESTADO_LABEL_HUMAN: Record<string, string> = {
  SOLICITADO: 'Solicitado',
  PENDIENTE_IMPRESION: 'Pendiente de impresión',
  REALIZADO: 'Realizado',
  ENTREGADO: 'Entregado',
  CANCELADO: 'Cancelado',
};

/**
 * Independent delivery/finalization confirmation popup with optional exception reason.
 */
export function EntregarPedidoModal({
  open,
  pedido,
  onClose,
  onDelivered,
}: EntregarPedidoModalProps) {
  const [motivo, setMotivo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverRequiresException, setServerRequiresException] = useState(false);
  const [serverExceptionMessage, setServerExceptionMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setMotivo('');
      setBusy(false);
      setError(null);
      setServerRequiresException(false);
      setServerExceptionMessage(null);
    }
  }, [open, pedido?.id]);

  if (!pedido) {
    return null;
  }

  const tieneSaldo =
    pedido.montoTotal === null ||
    pedido.saldoPendiente === null ||
    pedido.saldoPendiente > 0;
  const requiresException = tieneSaldo || serverRequiresException;
  const noRealizado = pedido.estado !== 'REALIZADO';

  const warnings: string[] = [];
  if (tieneSaldo) {
    warnings.push(
      pedido.montoTotal === null
        ? 'El pedido todavía está A cotizar (sin precio total definido).'
        : `Todavía queda un saldo pendiente de ${formatMoney(pedido.saldoPendiente)} sin abonar.`,
    );
  } else if (serverExceptionMessage) {
    warnings.push(serverExceptionMessage);
  }
  if (noRealizado) {
    const label = ESTADO_LABEL_HUMAN[pedido.estado] ?? pedido.estado;
    warnings.push(`El pedido todavía está en estado "${label}" (aún no fue marcado como Realizado).`);
  }

  const question =
    warnings.length > 0
      ? requiresException
        ? `¿Seguro que querés dar por finalizado y entregado el pedido #${pedido.numeroPedido} antes de que se abone el total?`
        : `¿Seguro que querés dar por finalizado y entregado el pedido #${pedido.numeroPedido} igualmente?`
      : `¿Querés dar por finalizado el pedido #${pedido.numeroPedido}? Al confirmar quedará marcado como Entregado (concluido).`;

  const confirmLabel = requiresException ? 'Sí, finalizar con excepción' : 'Sí, dar por finalizado';

  const handleConfirm = async () => {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    const trimmedMotivo = motivo.trim();
    const mergedNotes = mergeExceptionNotes(pedido.notasExcepcion, trimmedMotivo);
    try {
      const updated = await entregarPedido(pedido.id, {
        ...(requiresException ? { excepcionEntrega: true } : {}),
        ...(mergedNotes ? { notasExcepcion: mergedNotes } : {}),
      });
      onDelivered(
        updated,
        requiresException
          ? `Pedido #${pedido.numeroPedido} finalizado y entregado con excepción.`
          : `Pedido #${pedido.numeroPedido} finalizado y entregado.`,
      );
    } catch (err: unknown) {
      if (err instanceof ApiError && err.confirmationField === 'excepcionEntrega') {
        setServerRequiresException(true);
        setServerExceptionMessage(
          extractHumanErrorMessage(
            err,
            'El pedido tiene saldo pendiente; confirmá si deseás entregarlo con excepción.',
          ),
        );
        return;
      }
      setError(extractHumanErrorMessage(err, 'No se pudo marcar el pedido como entregado.'));
    } finally {
      setBusy(false);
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

  return (
    <ModalDialog
      open={open}
      size="lg"
      title={`Entregar y finalizar — Pedido #${pedido.numeroPedido}`}
      headerContent={headerContent}
      disableClose={busy}
      onClose={onClose}
    >
      <div className="spiro-modal-body">
        {error && (
          <div className="spiro-alert" role="alert">
            {error}
          </div>
        )}

        {warnings.length > 0 && (
          <div className="spiro-alert spiro-alert--warn" role="status">
            {warnings.join(' ')}
          </div>
        )}

        <p style={{ margin: '0 0 var(--space-4)', fontSize: 'var(--text-base)', lineHeight: 1.5 }}>
          {question}
        </p>

        {requiresException && (
          <div className="spiro-field">
            <label htmlFor="ent-motivo">Motivo de la excepción (opcional)</label>
            <input
              id="ent-motivo"
              className="spiro-input"
              type="text"
              placeholder="Ej: Familiar / conocido, paga más adelante"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
            />
          </div>
        )}
      </div>

      <div className="spiro-modal-actions">
        <button
          type="button"
          className="spiro-btn spiro-btn--neutral"
          disabled={busy}
          onClick={onClose}
        >
          Cancelar
        </button>
        <button
          type="button"
          className="spiro-btn spiro-btn--gold"
          disabled={busy}
          onClick={() => void handleConfirm()}
        >
          {busy ? 'Finalizando...' : confirmLabel}
        </button>
      </div>
    </ModalDialog>
  );
}
