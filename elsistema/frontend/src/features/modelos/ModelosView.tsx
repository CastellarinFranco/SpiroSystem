import { useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDeleteModal } from '../../shared/components/ConfirmDeleteModal';
import {
  CloseIcon,
  EditIcon,
  ExternalLinkIcon,
  PlusIcon,
  SearchIcon,
} from '../../shared/components/Icons';
import { ListSkeleton, TableSkeleton } from '../../shared/components/Skeleton';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { useToast } from '../../shared/hooks/useToast';
import {
  copyTextToClipboard,
  extractHumanErrorMessage,
  formatDateShort,
  toSafeHttpUrl,
} from '../../shared/utils/formatters';
import {
  ModeloFormModal,
  type ModeloFormInitialValues,
} from './ModeloFormModal';
import {
  eliminarModelo,
  listarModelos,
  obtenerBitacoraModelo,
} from './modelosApi';
import type {
  BitacoraModeloEntry,
  Modelo,
  ModeloRecursoFiltro,
  ResultadoBitacora,
} from './types';
import './ModelosView.css';

interface ModeloModalState {
  open: boolean;
  mode: 'create' | 'edit';
  initialValues?: Partial<ModeloFormInitialValues>;
}

const LOG_FILTER_OPTIONS: ReadonlyArray<{ value: 'ALL' | ResultadoBitacora; label: string }> = [
  { value: 'ALL', label: 'Todos' },
  { value: 'BIEN', label: 'Bien' },
  { value: 'CON_DETALLES', label: 'Con detalles' },
];

function formatDecimalMetric(val: number | null | undefined, unit: string): string {
  if (val === null || val === undefined || Number.isNaN(val)) {
    return `— ${unit}`;
  }
  return `${Number(val).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${unit}`;
}

export function ModelosView() {
  const [modelos, setModelos] = useState<Modelo[]>([]);
  const [knownCategories, setKnownCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Filters
  const [filtroQ, setFiltroQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [filtroCategoria, setFiltroCategoria] = useState('');
  const [filtroRecurso, setFiltroRecurso] = useState<ModeloRecursoFiltro>('');

  // Selection & Bitacora
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [logFilter, setLogFilter] = useState<'ALL' | ResultadoBitacora>('ALL');
  const [bitacora, setBitacora] = useState<BitacoraModeloEntry[]>([]);
  const [bitacoraLoading, setBitacoraLoading] = useState(false);
  const [bitacoraError, setBitacoraError] = useState<string | null>(null);

  // Clipboard & Modals & Toast
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [formModal, setFormModal] = useState<ModeloModalState>({ open: false, mode: 'create' });
  const [deleteTarget, setDeleteTarget] = useState<Modelo | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const detailSlotRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const { toastMessage, showToast } = useToast();

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        globalThis.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!filtroQ) {
      setDebouncedQ('');
      return;
    }
    const timer = globalThis.setTimeout(() => setDebouncedQ(filtroQ), 200);
    return () => globalThis.clearTimeout(timer);
  }, [filtroQ]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);

    const hasServerFilters = Boolean(debouncedQ.trim() || filtroCategoria);
    listarModelos(
      {
        q: debouncedQ || undefined,
        categoria: filtroCategoria || undefined,
      },
      controller.signal,
    )
      .then((list) => {
        if (controller.signal.aborted) {
          return;
        }
        setModelos(list);
        if (!hasServerFilters) {
          const fresh = new Set<string>();
          for (const item of list) {
            if (item.categoria?.trim()) {
              fresh.add(item.categoria.trim());
            }
          }
          setKnownCategories(Array.from(fresh).sort((a, b) => a.localeCompare(b, 'es')));
        } else {
          setKnownCategories((prev) => {
            const merged = new Set(prev);
            for (const item of list) {
              if (item.categoria?.trim()) {
                merged.add(item.categoria.trim());
              }
            }
            return Array.from(merged).sort((a, b) => a.localeCompare(b, 'es'));
          });
        }
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
          return;
        }
        setLoadError(extractHumanErrorMessage(error, 'No se pudieron cargar los modelos.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [debouncedQ, filtroCategoria, reloadNonce]);

  const filteredModelos = useMemo(() => {
    return modelos.filter((m) => {
      if (filtroRecurso === 'origen' && !m.urlOrigen) return false;
      if (filtroRecurso === 'drive' && !m.urlPublicidadDrive) return false;
      if (filtroRecurso === 'ruta' && !m.rutaArchivoLocal) return false;
      return true;
    });
  }, [filtroRecurso, modelos]);

  const selectedModelo = useMemo(
    () => filteredModelos.find((m) => m.id === selectedId) ?? null,
    [filteredModelos, selectedId],
  );
  const selectedModeloId = selectedModelo?.id ?? null;

  useEffect(() => {
    if (selectedModeloId === null) {
      setBitacora([]);
      setBitacoraError(null);
      setBitacoraLoading(false);
      return;
    }
    const controller = new AbortController();
    setBitacoraLoading(true);
    setBitacoraError(null);

    obtenerBitacoraModelo(selectedModeloId, logFilter === 'ALL' ? undefined : logFilter, controller.signal)
      .then((entries) => {
        if (controller.signal.aborted) {
          return;
        }
        setBitacora(entries);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
          return;
        }
        setBitacoraError(extractHumanErrorMessage(error, 'No se pudo cargar la bitácora técnica.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setBitacoraLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [selectedModeloId, logFilter, reloadNonce]);

  const isSplit = selectedModelo !== null;

  useEffect(() => {
    if (detailSlotRef.current) {
      detailSlotRef.current.inert = !isSplit;
    }
  }, [isSplit]);

  const clearFilters = () => {
    setFiltroQ('');
    setFiltroCategoria('');
    setFiltroRecurso('');
  };

  const handleCopyPath = async (modeloId: number, path: string) => {
    const copied = await copyTextToClipboard(path);
    if (!copied) {
      showToast('No se pudo copiar la ruta al portapapeles.');
      return;
    }
    setCopiedId(modeloId);
    showToast('Ruta copiada al portapapeles.');
    if (copyTimerRef.current !== null) {
      globalThis.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = globalThis.setTimeout(() => {
      setCopiedId(null);
      copyTimerRef.current = null;
    }, 1400);
  };

  const openEditModal = (modelo: Modelo) => {
    setFormModal({
      open: true,
      mode: 'edit',
      initialValues: {
        id: modelo.id,
        nombre: modelo.nombre,
        categoria: modelo.categoria ?? '',
        urlOrigen: modelo.urlOrigen ?? '',
        urlPublicidadDrive: modelo.urlPublicidadDrive ?? '',
        rutaArchivoLocal: modelo.rutaArchivoLocal ?? '',
        notasTecnicas: modelo.notasTecnicas ?? '',
      },
    });
  };

  const handleSavedModelo = (saved: Modelo) => {
    setModelos((prev) => {
      const exists = prev.some((m) => m.id === saved.id);
      return exists ? prev.map((m) => (m.id === saved.id ? saved : m)) : [saved, ...prev];
    });
    if (saved.categoria?.trim()) {
      const cat = saved.categoria.trim();
      setKnownCategories((prev) =>
        prev.includes(cat) ? prev : [...prev, cat].sort((a, b) => a.localeCompare(b, 'es')),
      );
    }
    setLogFilter('ALL');
    setSelectedId(saved.id);
    setFormModal({ open: false, mode: 'create' });
    setReloadNonce((n) => n + 1);
    showToast(formModal.mode === 'edit' ? 'Cambios guardados en el modelo.' : 'Modelo agregado correctamente.');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await eliminarModelo(deleteTarget.id);
      setModelos((prev) => prev.filter((m) => m.id !== deleteTarget.id));
      if (selectedId === deleteTarget.id) {
        setSelectedId(null);
      }
      setDeleteTarget(null);
      showToast('Modelo eliminado.');
    } catch (error: unknown) {
      setDeleteError(extractHumanErrorMessage(error, 'No se pudo eliminar el modelo.'));
    } finally {
      setDeleteBusy(false);
    }
  };

  const hasActiveFilters = Boolean(filtroQ.trim() || filtroCategoria || filtroRecurso);

  return (
    <section aria-label="Modelos 3D">
      <div className="spiro-view-header">
        <h1 className="spiro-view-title">Modelos 3D</h1>
        <button
          type="button"
          className="spiro-btn spiro-btn--wine"
          onClick={() => setFormModal({ open: true, mode: 'create' })}
        >
          <PlusIcon />
          Nuevo modelo
        </button>
      </div>

      <section className="spiro-card spiro-filters-card" aria-label="Filtros de modelos">
        <div className="spiro-filters-body">
          <div className="spiro-filters-grid spiro-filters-grid--3">
            <div className="spiro-field">
              <label htmlFor="f-modelo-q">Nombre o notas</label>
              <div className="spiro-input-icon-wrap">
                <SearchIcon />
                <input
                  id="f-modelo-q"
                  className="spiro-input"
                  type="search"
                  placeholder="Ej: Dragón, brim, PLA..."
                  value={filtroQ}
                  onChange={(e) => setFiltroQ(e.target.value)}
                />
              </div>
            </div>

            <div className="spiro-field">
              <label htmlFor="f-modelo-cat">Categoría</label>
              <select
                id="f-modelo-cat"
                className="spiro-select"
                value={filtroCategoria}
                onChange={(e) => setFiltroCategoria(e.target.value)}
              >
                <option value="">Todas las categorías</option>
                {knownCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="spiro-field">
              <label htmlFor="f-modelo-recurso">Recursos</label>
              <select
                id="f-modelo-recurso"
                className="spiro-select"
                value={filtroRecurso}
                onChange={(e) => setFiltroRecurso(e.target.value as ModeloRecursoFiltro)}
              >
                <option value="">Todos</option>
                <option value="origen">Con enlace de origen</option>
                <option value="drive">Con carpeta de Drive</option>
                <option value="ruta">Con archivo local</option>
              </select>
            </div>
          </div>

          <div className="spiro-filters-footer">
            <span className="spiro-results-count">
              {`Mostrando ${filteredModelos.length} ${filteredModelos.length === 1 ? 'modelo' : 'modelos'}`}
            </span>
            <button
              type="button"
              className="spiro-btn spiro-btn--ghost spiro-btn--sm"
              onClick={clearFilters}
            >
              Limpiar filtros
            </button>
          </div>
        </div>
      </section>

      <div className={`spiro-workspace-grid ${isSplit ? 'spiro-workspace-grid--split' : ''}`}>
        <div className="spiro-card">
          {loading ? (
            <TableSkeleton rows={6} columns={4} label="Cargando modelos..." />
          ) : loadError ? (
            <div className="spiro-modelos-state" role="alert">
              <span>{loadError}</span>
              <button
                type="button"
                className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                Reintentar
              </button>
            </div>
          ) : filteredModelos.length === 0 ? (
            <div className="spiro-empty-state">
              <SearchIcon size={28} />
              <strong>{hasActiveFilters ? 'No encontramos modelos' : 'Todavía no hay modelos'}</strong>
              <span>
                {hasActiveFilters
                  ? 'Probá cambiando la categoría o los filtros de búsqueda.'
                  : 'Agregá el primer diseño para llevar su historial técnico.'}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                  onClick={clearFilters}
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          ) : (
            <div className="spiro-model-list">
              {filteredModelos.map((modelo) => {
                const isSelected = modelo.id === selectedId;
                const safeOrigenUrl = toSafeHttpUrl(modelo.urlOrigen);
                const safeDriveUrl = toSafeHttpUrl(modelo.urlPublicidadDrive);
                return (
                  <article
                    key={modelo.id}
                    className={`spiro-model-item ${isSelected ? 'spiro-model-item--selected' : ''}`}
                    tabIndex={0}
                    onClick={() => {
                      setLogFilter('ALL');
                      setSelectedId((curr) => (curr === modelo.id ? null : modelo.id));
                    }}
                    onKeyDown={(e) => {
                      if (e.target !== e.currentTarget) {
                        return;
                      }
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setLogFilter('ALL');
                        setSelectedId((curr) => (curr === modelo.id ? null : modelo.id));
                      }
                    }}
                  >
                    <div className="spiro-model-item-top">
                      <div className="spiro-model-item-title">
                        <span className="spiro-primary-name">{modelo.nombre}</span>
                        {modelo.categoria && (
                          <span className="spiro-category-tag">{modelo.categoria}</span>
                        )}
                      </div>

                      <div className="spiro-row-actions spiro-hide-on-split">
                        <button
                          type="button"
                          className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLogFilter('ALL');
                            setSelectedId(modelo.id);
                          }}
                        >
                          Ver
                        </button>
                        <button
                          type="button"
                          className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditModal(modelo);
                          }}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="spiro-btn spiro-btn--danger spiro-btn--sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteError(null);
                            setDeleteTarget(modelo);
                          }}
                        >
                          Eliminar
                        </button>
                      </div>
                    </div>

                    {(safeOrigenUrl || safeDriveUrl) && (
                      <div className="spiro-links-row">
                        {safeOrigenUrl && (
                          <a
                            className="spiro-ext-link"
                            href={safeOrigenUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <ExternalLinkIcon />
                            Enlace de origen
                          </a>
                        )}
                        {safeDriveUrl && (
                          <a
                            className="spiro-ext-link"
                            href={safeDriveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <ExternalLinkIcon />
                            Drive Publicidad
                          </a>
                        )}
                      </div>
                    )}

                    {modelo.rutaArchivoLocal && (
                      <div className="spiro-path-chip">
                        <span>{modelo.rutaArchivoLocal}</span>
                        <button
                          type="button"
                          className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleCopyPath(modelo.id, modelo.rutaArchivoLocal ?? '');
                          }}
                        >
                          {copiedId === modelo.id ? 'Copiada' : 'Copiar ruta'}
                        </button>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>

        <div ref={detailSlotRef} className="spiro-detail-slot" aria-hidden={!isSplit}>
          <aside className="spiro-card spiro-detail-panel" aria-label="Detalle del modelo">
            <div className="spiro-card-header">
              <div>
                <h2 className="spiro-card-title">{selectedModelo?.nombre ?? '—'}</h2>
                <span className="spiro-secondary-meta">
                  {selectedModelo?.categoria ? `Categoría: ${selectedModelo.categoria}` : 'Sin categoría'}
                </span>
              </div>
              <div className="spiro-detail-header-actions">
                <button
                  type="button"
                  className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                  onClick={() => {
                    if (selectedModelo) {
                      openEditModal(selectedModelo);
                    }
                  }}
                >
                  <EditIcon />
                  Editar
                </button>
                <button
                  type="button"
                  className="spiro-btn spiro-btn--danger spiro-btn--sm"
                  onClick={() => {
                    if (selectedModelo) {
                      setDeleteError(null);
                      setDeleteTarget(selectedModelo);
                    }
                  }}
                >
                  Eliminar
                </button>
                <button
                  type="button"
                  className="spiro-btn-icon"
                  aria-label="Cerrar detalle"
                  title="Cerrar detalle"
                  onClick={() => setSelectedId(null)}
                >
                  <CloseIcon />
                </button>
              </div>
            </div>

            <div className="spiro-card-body">
              {selectedModelo && (toSafeHttpUrl(selectedModelo.urlOrigen) || toSafeHttpUrl(selectedModelo.urlPublicidadDrive) || selectedModelo.rutaArchivoLocal) && (
                <div style={{ marginBottom: 'var(--space-4)' }}>
                  {(toSafeHttpUrl(selectedModelo.urlOrigen) || toSafeHttpUrl(selectedModelo.urlPublicidadDrive)) && (
                    <div className="spiro-links-row" style={{ marginTop: 0 }}>
                      {toSafeHttpUrl(selectedModelo.urlOrigen) && (
                        <a
                          className="spiro-ext-link"
                          href={toSafeHttpUrl(selectedModelo.urlOrigen) ?? undefined}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLinkIcon />
                          Enlace de origen
                        </a>
                      )}
                      {toSafeHttpUrl(selectedModelo.urlPublicidadDrive) && (
                        <a
                          className="spiro-ext-link"
                          href={toSafeHttpUrl(selectedModelo.urlPublicidadDrive) ?? undefined}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <ExternalLinkIcon />
                          Drive Publicidad
                        </a>
                      )}
                    </div>
                  )}

                  {selectedModelo.rutaArchivoLocal && (
                    <div className="spiro-path-chip">
                      <span>{selectedModelo.rutaArchivoLocal}</span>
                      <button
                        type="button"
                        className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                        onClick={() => void handleCopyPath(selectedModelo.id, selectedModelo.rutaArchivoLocal ?? '')}
                      >
                        {copiedId === selectedModelo.id ? 'Copiada' : 'Copiar ruta'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {selectedModelo?.notasTecnicas && (
                <p className="spiro-detail-notes">
                  <strong>Notas técnicas:</strong> {selectedModelo.notasTecnicas}
                </p>
              )}

              <h3 className="spiro-section-subtitle">Bitácora de impresiones</h3>
              <div className="spiro-filter-pills" role="group" aria-label="Filtrar bitácora por resultado">
                {LOG_FILTER_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`spiro-filter-pill ${logFilter === opt.value ? 'spiro-filter-pill--active' : ''}`}
                    onClick={() => setLogFilter(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {bitacoraLoading ? (
                <ListSkeleton rows={3} label="Cargando bitácora..." />
              ) : bitacoraError ? (
                <div className="spiro-alert" role="alert">
                  {bitacoraError}
                </div>
              ) : bitacora.length === 0 ? (
                <p className="spiro-secondary-meta">Sin registros en la bitácora para este filtro.</p>
              ) : (
                bitacora.map((entry) => (
                  <div key={entry.trabajoId} className="spiro-log-entry">
                    <div className="spiro-log-meta">
                      <span>
                        Pedido <strong>#{entry.numeroPedido ?? entry.pedidoId}</strong>
                        {entry.clienteDisplay ? ` · ${entry.clienteDisplay}` : ''}
                        {` · ${formatDateShort(entry.fechaFin ?? entry.fechaInicio ?? entry.createdAt)}`}
                      </span>
                      {entry.resultadoBitacora ? (
                        <StatusBadge status={entry.resultadoBitacora} />
                      ) : (
                        <span className="spiro-secondary-meta">Sin evaluar</span>
                      )}
                    </div>
                    <div className="spiro-log-specs">
                      <span>{`Filamento: ${entry.tipoFilamento?.trim() || '—'}`}</span>
                      <span>{formatDecimalMetric(entry.cantidadFilamentoG, 'g')}</span>
                      <span>{formatDecimalMetric(entry.horasImpresion, 'h')}</span>
                    </div>
                    {entry.notasTecnicas && (
                      <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
                        {entry.notasTecnicas}
                      </p>
                    )}
                    {toSafeHttpUrl(entry.urlFotoResultado) && (
                      <a
                        href={toSafeHttpUrl(entry.urlFotoResultado) ?? undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="spiro-ext-link"
                        style={{ marginTop: 'var(--space-1)', display: 'inline-flex' }}
                      >
                        Ver foto
                      </a>
                    )}
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      </div>

      <ModeloFormModal
        open={formModal.open}
        mode={formModal.mode}
        initialValues={formModal.initialValues}
        onClose={() => setFormModal((prev) => ({ ...prev, open: false }))}
        onSaved={handleSavedModelo}
      />

      <ConfirmDeleteModal
        open={deleteTarget !== null}
        title={deleteTarget ? `¿Eliminar ${deleteTarget.nombre}?` : '¿Eliminar modelo?'}
        description="Dejará de aparecer en el catálogo de modelos."
        error={deleteError}
        busy={deleteBusy}
        onCancel={() => {
          setDeleteTarget(null);
          setDeleteError(null);
        }}
        onConfirm={() => void handleConfirmDelete()}
      />

      {toastMessage && (
        <div className="spiro-toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}
    </section>
  );
}
