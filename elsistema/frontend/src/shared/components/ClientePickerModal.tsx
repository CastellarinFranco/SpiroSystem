import { useEffect, useMemo, useState } from 'react';
import { ClienteFormModal } from '../../features/clientes/ClienteFormModal';
import { listarClientes } from '../../features/clientes/clientesApi';
import {
  type ClienteDetalle,
  type ClienteResumen,
  getClienteDisplayName,
} from '../../features/clientes/types';
import { extractHumanErrorMessage, normalizeSearchText } from '../utils/formatters';
import { PlusIcon, SearchIcon } from './Icons';
import { ModalDialog } from './ModalDialog';
import { TableSkeleton } from './Skeleton';

export type ClientePickerSelection = Pick<
  ClienteResumen,
  'id' | 'nombreCompleto' | 'apodo' | 'whatsapp' | 'instagram'
>;

export interface ClientePickerModalProps {
  open: boolean;
  onClose: () => void;
  onSelect: (cliente: ClientePickerSelection) => void;
}

/**
 * Modal client selector with inline creation via ClienteFormModal (without stacking modals).
 */
export function ClientePickerModal({ open, onClose, onSelect }: ClientePickerModalProps) {
  const [clientes, setClientes] = useState<ClienteResumen[]>([]);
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

    listarClientes(undefined, controller.signal)
      .then((list) => {
        setClientes(list);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setClientes([]);
        setError(extractHumanErrorMessage(err, 'No se pudieron cargar los clientes.'));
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
      return clientes;
    }
    return clientes.filter((c) => {
      const hay = normalizeSearchText(
        [c.nombreCompleto, c.apodo, c.whatsapp, c.instagram].filter(Boolean).join(' '),
      );
      return hay.includes(q);
    });
  }, [clientes, query]);

  const handleCreated = (saved: ClienteDetalle) => {
    setCreateOpen(false);
    onSelect({
      id: saved.id,
      nombreCompleto: saved.nombreCompleto,
      apodo: saved.apodo,
      whatsapp: saved.whatsapp,
      instagram: saved.instagram,
    });
    onClose();
  };

  return (
    <>
      <ModalDialog open={open && !createOpen} title="Buscar cliente" onClose={onClose}>
        <div className="spiro-modal-body">
          <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-3)' }}>
            <div className="spiro-input-icon-wrap" style={{ flex: 1 }}>
              <SearchIcon />
              <input
                className="spiro-input"
                type="search"
                aria-label="Buscar cliente"
                placeholder="Buscar por nombre, apodo, WhatsApp o Instagram..."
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
              Nuevo cliente
            </button>
          </div>

          {error && (
            <div className="spiro-alert" role="alert">
              {error}
            </div>
          )}

          {loading ? (
            <TableSkeleton rows={4} columns={3} compact label="Cargando clientes..." />
          ) : filtered.length === 0 ? (
            <div className="spiro-empty-state">
              <strong>Sin clientes coincidentes</strong>
              <span>Probá otra búsqueda o creá uno nuevo desde aquí.</span>
            </div>
          ) : (
            <div className="spiro-table-wrap">
              <table className="spiro-table">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>WhatsApp</th>
                    <th>Instagram</th>
                    <th className="actions-col" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((cliente) => (
                    <tr
                      key={cliente.id}
                      className="spiro-row-selectable"
                      onClick={() => {
                        onSelect(cliente);
                        onClose();
                      }}
                    >
                      <td>
                        <span className="spiro-primary-name">{getClienteDisplayName(cliente)}</span>
                        {cliente.nombreCompleto && cliente.apodo && (
                          <span className="spiro-secondary-meta">Apodo: {cliente.apodo}</span>
                        )}
                      </td>
                      <td className="num">{cliente.whatsapp ?? '—'}</td>
                      <td>{cliente.instagram ?? '—'}</td>
                      <td className="actions-col">
                        <button
                          type="button"
                          className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelect(cliente);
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

      <ClienteFormModal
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
