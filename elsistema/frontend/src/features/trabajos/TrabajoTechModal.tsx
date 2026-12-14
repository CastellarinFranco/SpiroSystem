import { type FormEvent, useEffect, useState } from 'react';
import { ModalDialog } from '../../shared/components/ModalDialog';
import {
  extractHumanErrorMessage,
  isValidOptionalHttpUrl,
} from '../../shared/utils/formatters';
import { actualizarTrabajo } from './trabajosApi';
import type { ResultadoBitacora, TrabajoImpresion } from './types';

export interface TrabajoTechModalProps {
  open: boolean;
  trabajo: TrabajoImpresion | null;
  onClose: () => void;
  onSaved: (updated: TrabajoImpresion) => void;
}

function toNullablePositiveNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

/**
 * Modal for editing optional technical parameters and result log of a print job.
 */
export function TrabajoTechModal({
  open,
  trabajo,
  onClose,
  onSaved,
}: TrabajoTechModalProps) {
  const [tipoFilamento, setTipoFilamento] = useState('');
  const [resultadoBitacora, setResultadoBitacora] = useState<ResultadoBitacora | ''>('');
  const [cantidadFilamentoRaw, setCantidadFilamentoRaw] = useState('');
  const [horasRaw, setHorasRaw] = useState('');
  const [urlFotoResultado, setUrlFotoResultado] = useState('');
  const [notasTecnicas, setNotasTecnicas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !trabajo) {
      return;
    }
    setError(null);
    setSubmitting(false);
    setTipoFilamento(trabajo.tipoFilamento ?? '');
    setResultadoBitacora(trabajo.resultadoBitacora ?? '');
    setCantidadFilamentoRaw(
      trabajo.cantidadFilamentoG !== null ? String(trabajo.cantidadFilamentoG) : '',
    );
    setHorasRaw(trabajo.horasImpresion !== null ? String(trabajo.horasImpresion) : '');
    setUrlFotoResultado(trabajo.urlFotoResultado ?? '');
    setNotasTecnicas(trabajo.notasTecnicas ?? '');
  }, [open, trabajo]);

  if (!trabajo) {
    return null;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const grams = toNullablePositiveNumber(cantidadFilamentoRaw);
    if (cantidadFilamentoRaw.trim() && (grams === null || grams <= 0)) {
      setError('La cantidad de filamento debe ser mayor a cero.');
      return;
    }
    const hours = toNullablePositiveNumber(horasRaw);
    if (horasRaw.trim() && (hours === null || hours <= 0)) {
      setError('Las horas de impresión deben ser mayores a cero.');
      return;
    }
    if (!isValidOptionalHttpUrl(urlFotoResultado)) {
      setError('La URL foto de resultado debe comenzar con http:// o https://.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = await actualizarTrabajo(trabajo.id, {
        tipoFilamento: tipoFilamento.trim(),
        cantidadFilamentoG: grams,
        horasImpresion: hours,
        resultadoBitacora: resultadoBitacora === '' ? null : resultadoBitacora,
        notasTecnicas: notasTecnicas.trim(),
        urlFotoResultado: urlFotoResultado.trim(),
        limpiarCantidadFilamentoG: cantidadFilamentoRaw.trim() === '',
        limpiarHorasImpresion: horasRaw.trim() === '',
        limpiarResultadoBitacora: resultadoBitacora === '',
      });
      onSaved(updated);
    } catch (err: unknown) {
      setError(extractHumanErrorMessage(err, 'No se pudo guardar el registro técnico.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog open={open} title="Registro técnico del trabajo" disableClose={submitting} onClose={onClose}>
      <form onSubmit={(event) => void handleSubmit(event)} noValidate>
        <div className="spiro-modal-body">
          {error && (
            <div className="spiro-alert" role="alert">
              {error}
            </div>
          )}

          <div className="spiro-modal-grid">
            <div className="spiro-field">
              <label htmlFor="t-filamento">Filamento</label>
              <input
                id="t-filamento"
                className="spiro-input"
                type="text"
                maxLength={80}
                placeholder="Ej: PLA Silk Dorado"
                value={tipoFilamento}
                onChange={(e) => setTipoFilamento(e.target.value)}
              />
            </div>

            <div className="spiro-field">
              <label htmlFor="t-resultado">Resultado</label>
              <select
                id="t-resultado"
                className="spiro-select"
                value={resultadoBitacora}
                onChange={(e) => setResultadoBitacora(e.target.value as ResultadoBitacora | '')}
              >
                <option value="">Sin evaluar</option>
                <option value="BIEN">Bien</option>
                <option value="CON_DETALLES">Con detalles</option>
                <option value="PROBLEMA_DETECTADO">Problema detectado</option>
              </select>
            </div>

            <div className="spiro-field">
              <label htmlFor="t-gramos">Gramos (g)</label>
              <input
                id="t-gramos"
                className="spiro-input"
                type="number"
                min="0.01"
                step="0.01"
                value={cantidadFilamentoRaw}
                onChange={(e) => setCantidadFilamentoRaw(e.target.value)}
              />
            </div>

            <div className="spiro-field">
              <label htmlFor="t-horas">Horas</label>
              <input
                id="t-horas"
                className="spiro-input"
                type="number"
                min="0.01"
                step="0.01"
                value={horasRaw}
                onChange={(e) => setHorasRaw(e.target.value)}
              />
            </div>

            <div className="spiro-field spiro-field--full">
              <label htmlFor="t-foto">URL foto de resultado (opcional)</label>
              <input
                id="t-foto"
                className="spiro-input"
                type="url"
                maxLength={500}
                placeholder="https://..."
                value={urlFotoResultado}
                onChange={(e) => setUrlFotoResultado(e.target.value)}
              />
            </div>

            <div className="spiro-field spiro-field--full">
              <label htmlFor="t-notas">Notas técnicas</label>
              <textarea
                id="t-notas"
                className="spiro-textarea"
                placeholder="Temperatura, soportes, ajustes o detalles detectados..."
                value={notasTecnicas}
                onChange={(e) => setNotasTecnicas(e.target.value)}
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
            {submitting ? 'Guardando...' : 'Guardar registro'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
