import { type FormEvent, useEffect, useState } from 'react';
import { ModalDialog } from '../../shared/components/ModalDialog';

export interface ExceptionConfirmModalProps {
  open: boolean;
  title?: string;
  message: string;
  error?: string | null;
  initialNotes?: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: (notasExcepcion: string | null) => void;
}

/**
 * Confirmation modal for commercial rules that require explicit manual exception approval.
 */
export function ExceptionConfirmModal({
  open,
  title = 'Confirmar excepción',
  message,
  error = null,
  initialNotes = '',
  busy = false,
  onCancel,
  onConfirm,
}: ExceptionConfirmModalProps) {
  const [notes, setNotes] = useState(initialNotes);

  useEffect(() => {
    if (open) {
      setNotes(initialNotes);
    }
  }, [open, initialNotes]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) {
      return;
    }
    const trimmed = notes.trim();
    onConfirm(trimmed.length > 0 ? trimmed : null);
  };

  return (
    <ModalDialog open={open} title={title} size="sm" disableClose={busy} onClose={onCancel}>
      <form onSubmit={handleSubmit} noValidate>
        <div className="spiro-modal-body">
          {error && (
            <div className="spiro-alert" role="alert">
              {error}
            </div>
          )}
          <div className="spiro-alert spiro-alert--warn" role="status">
            {message}
          </div>
          <div className="spiro-field">
            <label htmlFor="exc-motivo-input">Motivo (opcional)</label>
            <input
              id="exc-motivo-input"
              className="spiro-input"
              type="text"
              disabled={busy}
              placeholder="Ej: Familiar / conocido, retira hoy y transfiere después"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>
        <div className="spiro-modal-actions">
          <button
            type="button"
            className="spiro-btn spiro-btn--neutral"
            disabled={busy}
            onClick={onCancel}
          >
            Cancelar
          </button>
          <button
            type="submit"
            className="spiro-btn spiro-btn--gold"
            disabled={busy}
          >
            {busy ? 'Confirmando...' : 'Confirmar excepción'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
