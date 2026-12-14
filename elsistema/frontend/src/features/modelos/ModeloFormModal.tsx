import { type FormEvent, useEffect, useState } from 'react';
import { ModalDialog } from '../../shared/components/ModalDialog';
import { extractHumanErrorMessage, isValidOptionalHttpUrl } from '../../shared/utils/formatters';
import { actualizarModelo, crearModelo } from './modelosApi';
import type { Modelo, ModeloRequest } from './types';

export interface ModeloFormInitialValues {
  id?: number;
  nombre: string;
  categoria: string;
  urlOrigen: string;
  urlPublicidadDrive: string;
  rutaArchivoLocal: string;
  notasTecnicas: string;
}

export interface ModeloFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialValues?: Partial<ModeloFormInitialValues>;
  onClose: () => void;
  onSaved: (saved: Modelo) => void;
}

function emptyDraft(): ModeloFormInitialValues {
  return {
    nombre: '',
    categoria: '',
    urlOrigen: '',
    urlPublicidadDrive: '',
    rutaArchivoLocal: '',
    notasTecnicas: '',
  };
}

function toNullable(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Reusable create/edit modal for 3D models. Draft state stays isolated until confirmed.
 */
export function ModeloFormModal({
  open,
  mode,
  initialValues,
  onClose,
  onSaved,
}: ModeloFormModalProps) {
  const [draft, setDraft] = useState<ModeloFormInitialValues>(emptyDraft);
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
      nombre: initialValues?.nombre ?? '',
      categoria: initialValues?.categoria ?? '',
      urlOrigen: initialValues?.urlOrigen ?? '',
      urlPublicidadDrive: initialValues?.urlPublicidadDrive ?? '',
      rutaArchivoLocal: initialValues?.rutaArchivoLocal ?? '',
      notasTecnicas: initialValues?.notasTecnicas ?? '',
    });
  }, [open, mode, initialValues]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const nombre = draft.nombre.trim();
    if (!nombre) {
      setError('Ingresá un nombre para el modelo.');
      return;
    }
    if (!isValidOptionalHttpUrl(draft.urlOrigen)) {
      setError('El enlace de origen debe comenzar con http:// o https://.');
      return;
    }
    if (!isValidOptionalHttpUrl(draft.urlPublicidadDrive)) {
      setError('La carpeta de Google Drive debe comenzar con http:// o https://.');
      return;
    }

    const payload: ModeloRequest = {
      nombre,
      categoria: toNullable(draft.categoria),
      urlOrigen: toNullable(draft.urlOrigen),
      urlPublicidadDrive: toNullable(draft.urlPublicidadDrive),
      rutaArchivoLocal: toNullable(draft.rutaArchivoLocal),
      notasTecnicas: toNullable(draft.notasTecnicas),
    };

    setSubmitting(true);
    setError(null);
    try {
      const saved =
        mode === 'edit' && draft.id !== undefined
          ? await actualizarModelo(draft.id, payload)
          : await crearModelo(payload);
      onSaved(saved);
    } catch (err: unknown) {
      setError(extractHumanErrorMessage(err, 'No se pudo guardar el modelo.'));
    } finally {
      setSubmitting(false);
    }
  };

  const title = mode === 'edit' ? 'Editar modelo' : 'Nuevo modelo';
  const submitLabel =
    submitting
      ? 'Guardando...'
      : mode === 'edit'
        ? 'Guardar cambios'
        : 'Guardar modelo';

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
              <label htmlFor="modelo-nombre">Nombre del modelo *</label>
              <input
                id="modelo-nombre"
                className="spiro-input"
                type="text"
                maxLength={120}
                placeholder="Ej: Dragón Articulado 25cm"
                value={draft.nombre}
                onChange={(e) => setDraft((prev) => ({ ...prev, nombre: e.target.value }))}
              />
            </div>

            <div className="spiro-field">
              <label htmlFor="modelo-categoria">Categoría</label>
              <input
                id="modelo-categoria"
                className="spiro-input"
                type="text"
                maxLength={60}
                placeholder="Ej: Decoración, Mates, Llaveros"
                value={draft.categoria}
                onChange={(e) => setDraft((prev) => ({ ...prev, categoria: e.target.value }))}
              />
            </div>

            <div className="spiro-field spiro-field--full">
              <label htmlFor="modelo-origen">Enlace de origen (MakerWorld / Cults3D)</label>
              <input
                id="modelo-origen"
                className="spiro-input"
                type="url"
                maxLength={500}
                placeholder="https://makerworld.com/..."
                value={draft.urlOrigen}
                onChange={(e) => setDraft((prev) => ({ ...prev, urlOrigen: e.target.value }))}
              />
            </div>

            <div className="spiro-field spiro-field--full">
              <label htmlFor="modelo-drive">Carpeta de Google Drive</label>
              <input
                id="modelo-drive"
                className="spiro-input"
                type="url"
                maxLength={500}
                placeholder="https://drive.google.com/..."
                value={draft.urlPublicidadDrive}
                onChange={(e) => setDraft((prev) => ({ ...prev, urlPublicidadDrive: e.target.value }))}
              />
            </div>

            <div className="spiro-field spiro-field--full">
              <label htmlFor="modelo-ruta">Ruta de archivo local</label>
              <input
                id="modelo-ruta"
                className="spiro-input"
                type="text"
                maxLength={500}
                placeholder="D:\Spiro\STL\..."
                value={draft.rutaArchivoLocal}
                onChange={(e) => setDraft((prev) => ({ ...prev, rutaArchivoLocal: e.target.value }))}
              />
            </div>

            <div className="spiro-field spiro-field--full">
              <label htmlFor="modelo-notas">Notas técnicas</label>
              <textarea
                id="modelo-notas"
                className="spiro-textarea"
                placeholder="Temperatura, soportes, brim, escala recomendada..."
                value={draft.notasTecnicas}
                onChange={(e) => setDraft((prev) => ({ ...prev, notasTecnicas: e.target.value }))}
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
