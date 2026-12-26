import { useEffect, useMemo, useState } from 'react';
import { ModeloFormModal } from '../../features/modelos/ModeloFormModal';
import { listarModelos } from '../../features/modelos/modelosApi';
import type { Modelo } from '../../features/modelos/types';
import { extractHumanErrorMessage, normalizeSearchText } from '../utils/formatters';
import { PlusIcon, SearchIcon } from './Icons';
import { ModalDialog } from './ModalDialog';
import { TableSkeleton } from './Skeleton';

export interface ModeloPickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (modelo: Modelo) => void;
}

/**
 * Modal 3D model selector with inline creation via ModeloFormModal (without stacking modals).
 */
export function ModeloPickerModal({ open, onClose, onSelect }: ModeloPickerModalProps) {
  const [modelos, setModelos] = useState<Modelo[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    if (!open) {
      setCreateOpen(false);
      return;
    }
    setQuery('');
    setCreateOpen(false);
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    listarModelos({}, controller.signal)
      .then((list) => {
        setModelos(list);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setModelos([]);
        setError(extractHumanErrorMessage(err, 'No se pudieron cargar los modelos.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(query);
    if (!q) {
      return modelos;
    }
    return modelos.filter((m) => {
      const hay = normalizeSearchText([m.nombre, m.categoria].filter(Boolean).join(' '));
      return hay.includes(q);
    });
  }, [modelos, query]);

  const handleCreated = (saved: Modelo) => {
    setCreateOpen(false);
    onSelect(saved);
    onClose();
  };

  return (
    <>
      <ModalDialog open={open && !createOpen} title="Buscar modelo" onClose={onClose}>
        <div className="spiro-modal-body">
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
            <div className="spiro-input-icon-wrap" style={{ flex: 1 }}>
              <SearchIcon />
              <input
                className="spiro-input"
                type="search"
                aria-label="Buscar modelo"
                placeholder="Buscar por nombre o categoría..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="spiro-btn spiro-btn--wine spiro-btn--sm"
              style={{ whiteSpace: 'nowrap' }}
              onClick={() => setCreateOpen(true)}
            >
              <PlusIcon size={14} />
              Nuevo modelo
            </button>
          </div>

          {error && (
            <div className="spiro-alert" role="alert">
              {error}
            </div>
          )}

          {loading ? (
            <TableSkeleton rows={4} columns={3} compact label="Cargando modelos..." />
          ) : filtered.length === 0 ? (
            <div className="spiro-empty-state">
              <strong>Sin modelos coincidentes</strong>
              <span>Probá otra búsqueda o creá uno nuevo desde aquí.</span>
            </div>
          ) : (
            <div className="spiro-table-wrap">
              <table className="spiro-table">
                <thead>
                  <tr>
                    <th>Modelo</th>
                    <th>Categoría</th>
                    <th className="actions-col" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((modelo) => (
                    <tr
                      key={modelo.id}
                      className="spiro-row-selectable"
                      onClick={() => {
                        onSelect(modelo);
                        onClose();
                      }}
                    >
                      <td>
                        <span className="spiro-primary-name">{modelo.nombre}</span>
                      </td>
                      <td>{modelo.categoria ?? '—'}</td>
                      <td className="actions-col">
                        <button
                          type="button"
                          className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelect(modelo);
                            onClose();
                          }}
                        >
                          Elegir
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </ModalDialog>

      <ModeloFormModal
        open={open && createOpen}
        mode="create"
        onClose={() => {
          setCreateOpen(false);
        }}
        onSaved={handleCreated}
      />
    </>
  );
}
