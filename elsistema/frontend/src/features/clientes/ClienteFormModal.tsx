import { type FormEvent, useEffect, useState } from 'react';
import { ModalDialog } from '../../shared/components/ModalDialog';
import { extractHumanErrorMessage } from '../../shared/utils/formatters';
import { actualizarCliente, crearCliente } from './clientesApi';
import type { ClienteDetalle, ClienteRequest } from './types';

export interface ClienteFormInitialValues {
  id?: number;
  nombreCompleto: string;
  apodo: string;
  whatsapp: string;
  instagram: string;
  notas: string;
}

export interface ClienteFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialValues?: Partial<ClienteFormInitialValues>;
  onClose: () => void;
  onSaved: (saved: ClienteDetalle) => void;
}

function emptyDraft(): ClienteFormInitialValues {
  return {
    nombreCompleto: '',
    apodo: '',
    whatsapp: '',
    instagram: '',
    notas: '',
  };
}

function toNullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Reusable create/edit modal for clients. Draft state stays isolated until confirmed.
 */
export function ClienteFormModal({
  open,
  mode,
  initialValues,
  onClose,
  onSaved,
}: ClienteFormModalProps) {
  const [draft, setDraft] = useState<ClienteFormInitialValues>(emptyDraft);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setError(null);
    setSubmitting(false);
    setDraft({
      id: initialValues?.id,
      nombreCompleto: initialValues?.nombreCompleto ?? '',
      apodo: initialValues?.apodo ?? '',
      whatsapp: initialValues?.whatsapp ?? '',
      instagram: initialValues?.instagram ?? '',
      notas: initialValues?.notas ?? '',
    });
  }, [open, mode, initialValues]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    if (!draft.nombreCompleto.trim() && !draft.apodo.trim()) {
      setError('Ingresá al menos un nombre completo o un apodo.');
      return;
    }
    if (mode === 'edit' && draft.id === undefined) {
      setError('No se pudo identificar el cliente a editar.');
      return;
    }

    const payload: ClienteRequest = {
      nombreCompleto: toNullable(draft.nombreCompleto),
      apodo: toNullable(draft.apodo),
      whatsapp: toNullable(draft.whatsapp),
      instagram: toNullable(draft.instagram),
      notas: toNullable(draft.notas),
    };

    setSubmitting(true);
    setError(null);
    try {
      const saved =
        mode === 'edit' && draft.id !== undefined
          ? await actualizarCliente(draft.id, payload)
          : await crearCliente(payload);
      onSaved(saved);
    } catch (err: unknown) {
      setError(extractHumanErrorMessage(err, 'No se pudo guardar el cliente.'));
    } finally {
      setSubmitting(false);
    }
  };

  const title = mode === 'edit' ? 'Editar cliente' : 'Nuevo cliente';
  const submitLabel =
    submitting
      ? 'Guardando...'
      : mode === 'edit'
        ? 'Guardar cambios'
        : 'Guardar cliente';

  return (
    <ModalDialog open={open} title={title} disableClose={submitting} onClose={onClose}>
      <form onSubmit={(event) => void handleSubmit(event)} noValidate>
        <div className="spiro-modal-body">
          {error && (
            <div className="spiro-alert" role="alert">
              {error}
            </div>
          )}
          <div className="spiro-modal-grid">
            <div className="spiro-field">
              <label htmlFor="cliente-nombre">Nombre completo</label>
              <input
                id="cliente-nombre"
                className="spiro-input"
                type="text"
                maxLength={120}
                placeholder="Ej: Ana Gómez"
                value={draft.nombreCompleto}
                onChange={(e) => setDraft((prev) => ({ ...prev, nombreCompleto: e.target.value }))}
              />
            </div>

            <div className="spiro-field">
              <label htmlFor="cliente-apodo">Apodo</label>
              <input
                id="cliente-apodo"
                className="spiro-input"
                type="text"
                maxLength={80}
                placeholder="Ej: Anita"
                value={draft.apodo}
                onChange={(e) => setDraft((prev) => ({ ...prev, apodo: e.target.value }))}
              />
            </div>

            <div className="spiro-field">
              <label htmlFor="cliente-wa">WhatsApp</label>
              <input
                id="cliente-wa"
                className="spiro-input"
                type="text"
                maxLength={30}
                placeholder="Ej: +54 9 351 444-5555"
                value={draft.whatsapp}
                onChange={(e) => setDraft((prev) => ({ ...prev, whatsapp: e.target.value }))}
              />
            </div>

            <div className="spiro-field">
              <label htmlFor="cliente-ig">Instagram</label>
              <input
                id="cliente-ig"
                className="spiro-input"
                type="text"
                maxLength={80}
                placeholder="Ej: @anita.3d"
                value={draft.instagram}
                onChange={(e) => setDraft((prev) => ({ ...prev, instagram: e.target.value }))}
              />
            </div>

            <div className="spiro-field spiro-field--full">
              <label htmlFor="cliente-notas">Notas</label>
              <textarea
                id="cliente-notas"
                className="spiro-textarea"
                placeholder="Preferencias de retiro, horarios o aclaraciones..."
                value={draft.notas}
                onChange={(e) => setDraft((prev) => ({ ...prev, notas: e.target.value }))}
              />
            </div>
          </div>
        </div>

        <div className="spiro-modal-actions">
          <button type="button" className="spiro-btn spiro-btn--neutral" disabled={submitting} onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" className="spiro-btn spiro-btn--wine" disabled={submitting}>
            {submitLabel}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
