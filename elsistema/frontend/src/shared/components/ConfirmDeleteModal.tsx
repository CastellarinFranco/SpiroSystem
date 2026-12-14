import { ModalDialog } from './ModalDialog';

export interface ConfirmDeleteModalProps {
  open: boolean;
  title: string;
  description: string;
  error?: string | null;
  busy?: boolean;
  confirmLabel?: string;
  busyLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDeleteModal({
  open,
  title,
  description,
  error = null,
  busy = false,
  confirmLabel = 'Eliminar',
  busyLabel = 'Eliminando...',
  onCancel,
  onConfirm,
}: ConfirmDeleteModalProps) {
  return (
    <ModalDialog open={open} title={title} size="sm" disableClose={busy} onClose={onCancel}>
      <div className="spiro-modal-body">
        {error && (
          <div className="spiro-alert" role="alert">
            {error}
          </div>
        )}
        <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
          {description}
        </p>
      </div>
      <div className="spiro-modal-actions">
        <button type="button" className="spiro-btn spiro-btn--neutral" disabled={busy} onClick={onCancel}>
          Cancelar
        </button>
        <button type="button" className="spiro-btn spiro-btn--danger" disabled={busy} onClick={onConfirm}>
          {busy ? busyLabel : confirmLabel}
        </button>
      </div>
    </ModalDialog>
  );
}
