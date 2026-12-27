import { useEffect, useMemo, useRef, useState } from 'react';
import { CloseIcon, EditIcon, FilterIcon, SearchIcon } from '../../shared/components/Icons';
import { ListSkeleton, TableSkeleton } from '../../shared/components/Skeleton';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { useToast } from '../../shared/hooks/useToast';
import {
  extractHumanErrorMessage,
  formatDateShort,
  normalizeSearchText,
  toSafeHttpUrl,
} from '../../shared/utils/formatters';
import { obtenerBitacoraModelo } from '../modelos/modelosApi';
import type { BitacoraModeloEntry } from '../modelos/types';
import { TrabajoTechModal } from './TrabajoTechModal';
import { actualizarTrabajo, listarTrabajos } from './trabajosApi';
import type { EstadoTrabajo, TrabajoImpresion } from './types';
import './TrabajosView.css';

const ESTADO_TRABAJO_PRIORITY: Record<EstadoTrabajo, number> = {
  IMPRIMIENDO: 0,
  PENDIENTE: 1,
  IMPRESO: 2,
};

function compareTrabajosByPriority(a: TrabajoImpresion, b: TrabajoImpresion): number {
  const prioDiff = ESTADO_TRABAJO_PRIORITY[a.estado] - ESTADO_TRABAJO_PRIORITY[b.estado];
  if (prioDiff !== 0) {
    return prioDiff;
  }
  const isFinished = a.estado === 'IMPRESO';
  if (a.fechaEstimada && b.fechaEstimada) {
    const cmp = a.fechaEstimada.localeCompare(b.fechaEstimada);
    if (cmp !== 0) {
      return isFinished ? -cmp : cmp;
    }
  } else if (a.fechaEstimada) {
    return -1;
  } else if (b.fechaEstimada) {
    return 1;
  }
  const numDiff = (a.numeroPedido ?? a.pedidoId) - (b.numeroPedido ?? b.pedidoId);
  return isFinished ? -numDiff : numDiff;
}

function isPedidoCerrado(trabajo: TrabajoImpresion): boolean {
  return trabajo.estadoPedido === 'ENTREGADO' || trabajo.estadoPedido === 'CANCELADO';
}

export function TrabajosView() {
  const [trabajos, setTrabajos] = useState<TrabajoImpresion[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Filters
  const [filtroQ, setFiltroQ] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<EstadoTrabajo | ''>('');
  const [filtersOpenMobile, setFiltersOpenMobile] = useState(false);

  // Selection & Bitacora
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [bitacora, setBitacora] = useState<BitacoraModeloEntry[]>([]);
  const [bitacoraLoading, setBitacoraLoading] = useState(false);
  const [bitacoraError, setBitacoraError] = useState<string | null>(null);
  const [bitacoraNonce, setBitacoraNonce] = useState(0);

  // Tech modal
  const [techModalOpen, setTechModalOpen] = useState(false);
  const [busyIds, setBusyIds] = useState<Record<number, boolean>>({});

  const detailSlotRef = useRef<HTMLDivElement | null>(null);
  const { toastMessage, showToast } = useToast();

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);

    listarTrabajos({}, controller.signal)
      .then((list) => {
        if (controller.signal.aborted) {
          return;
        }
        setTrabajos(list);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setLoadError(
          extractHumanErrorMessage(err, 'No se pudo cargar la cola de trabajos.'),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [reloadNonce]);

  const sortedAndFiltered = useMemo(() => {
    const q = normalizeSearchText(filtroQ);
    return [...trabajos]
      .filter((t) => {
        if (filtroEstado && t.estado !== filtroEstado) {
          return false;
        }
        if (q) {
          const displayNum = String(t.numeroPedido ?? t.pedidoId);
          const hay = normalizeSearchText(
            [
              displayNum,
              `#${displayNum}`,
              t.clienteDisplay,
              t.descripcionProducto,
              t.modeloNombre ?? '',
            ].join(' '),
          );
          if (!hay.includes(q)) {
            return false;
          }
        }
        return true;
      })
      .sort(compareTrabajosByPriority);
  }, [trabajos, filtroQ, filtroEstado]);

  const selected = useMemo(
    () => trabajos.find((t) => t.id === selectedId) ?? null,
    [trabajos, selectedId],
  );

  useEffect(() => {
    if (!selected || selected.modeloId === null) {
      setBitacora([]);
      setBitacoraLoading(false);
      setBitacoraError(null);
      return;
    }

    const controller = new AbortController();
    setBitacora([]);
    setBitacoraLoading(true);
    setBitacoraError(null);

    obtenerBitacoraModelo(selected.modeloId, undefined, controller.signal)
      .then((entries) => {
        if (controller.signal.aborted) {
          return;
        }
        setBitacora(entries);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setBitacoraError(
          extractHumanErrorMessage(err, 'No se pudo cargar la bitácora del modelo.'),
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setBitacoraLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [selected?.id, selected?.modeloId, bitacoraNonce]);

  const isSplit = selected !== null;

  useEffect(() => {
    if (detailSlotRef.current) {
      detailSlotRef.current.inert = !isSplit;
    }
  }, [isSplit]);

  const handleStateChange = async (trabajoId: number, nextEstado: EstadoTrabajo) => {
    setBusyIds((prev) => ({ ...prev, [trabajoId]: true }));
    try {
      const updated = await actualizarTrabajo(trabajoId, { estado: nextEstado });
      setTrabajos((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setBitacoraNonce((n) => n + 1);
      showToast('Estado del trabajo actualizado.');
    } catch (err: unknown) {
      showToast(extractHumanErrorMessage(err, 'No se pudo actualizar el estado del trabajo.'));
    } finally {
      setBusyIds((prev) => {
        const next = { ...prev };
        delete next[trabajoId];
        return next;
      });
    }
  };

  const activeFiltersCount = (filtroQ.trim() ? 1 : 0) + (filtroEstado ? 1 : 0);

  return (
    <section aria-label="Cola de trabajos">
      <div className="spiro-view-header">
        <h1 className="spiro-view-title">Cola de trabajos</h1>
      </div>

      <button
        type="button"
        className="spiro-btn spiro-btn--neutral spiro-btn--sm spiro-filters-toggle"
        onClick={() => setFiltersOpenMobile((prev) => !prev)}
      >
        <FilterIcon />
        Filtros
        {activeFiltersCount > 0 && (
          <span className="spiro-filters-badge">{activeFiltersCount}</span>
        )}
      </button>

      <section
        className={`spiro-card spiro-filters-card ${!filtersOpenMobile ? 'spiro-filters-card--collapsed' : ''}`}
        aria-label="Filtros de trabajos"
      >
        <div className="spiro-filters-body">
          <div className="spiro-filters-grid spiro-filters-grid--3">
            <div className="spiro-field">
              <label htmlFor="f-t-q">Buscar</label>
              <div className="spiro-input-icon-wrap">
                <SearchIcon />
                <input
                  id="f-t-q"
                  className="spiro-input"
                  type="search"
                  placeholder="Pedido, cliente, producto o modelo..."
                  value={filtroQ}
                  onChange={(e) => setFiltroQ(e.target.value)}
                />
              </div>
            </div>

            <div className="spiro-field">
              <label htmlFor="f-t-estado">Estado</label>
              <select
                id="f-t-estado"
                className="spiro-select"
                value={filtroEstado}
                onChange={(e) => setFiltroEstado(e.target.value as EstadoTrabajo | '')}
              >
                <option value="">Todos</option>
                <option value="PENDIENTE">Pendiente</option>
                <option value="IMPRIMIENDO">Imprimiendo</option>
                <option value="IMPRESO">Impreso</option>
              </select>
            </div>

            <div className="spiro-field">
              <span className="spiro-secondary-meta" style={{ margin: 0 }}>
                Ordenado por prioridad (en curso y pendientes primero)
              </span>
            </div>
          </div>

          <div className="spiro-filters-footer">
            <span className="spiro-results-count">
              Mostrando {sortedAndFiltered.length} de {trabajos.length} trabajos
            </span>
            <button
              type="button"
              className="spiro-btn spiro-btn--ghost spiro-btn--sm"
              onClick={() => {
                setFiltroQ('');
                setFiltroEstado('');
              }}
            >
              Limpiar filtros
            </button>
          </div>
        </div>
      </section>

      <div
        className={`spiro-workspace-grid ${isSplit ? 'spiro-workspace-grid--split' : ''}`}
        data-testid="trabajos-workspace"
      >
        <div className="spiro-card">
          {loading ? (
            <TableSkeleton rows={6} columns={6} label="Cargando cola de trabajos..." />
          ) : loadError ? (
            <div className="spiro-trabajos-state-msg" role="alert">
              <p>{loadError}</p>
              <button
                type="button"
                className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                Reintentar
              </button>
            </div>
          ) : sortedAndFiltered.length === 0 ? (
            <div className="spiro-empty-state">
              <strong>No hay trabajos en cola</strong>
              <span>Probá cambiando los filtros de búsqueda o estado.</span>
            </div>
          ) : (
            <div className="spiro-table-wrap">
              <table className="spiro-table">
                <thead>
                  <tr>
                    <th className="num">Pedido</th>
                    <th>Producto / Modelo</th>
                    <th>Cliente</th>
                    <th className="num">Entrega est.</th>
                    <th>Estado</th>
                    <th className="actions-col spiro-hide-on-split">Acción rápida</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedAndFiltered.map((t) => {
                    const isRowSelected = t.id === selectedId;
                    const busy = Boolean(busyIds[t.id]);
                    return (
                      <tr
                        key={t.id}
                        className={`spiro-row-selectable ${isRowSelected ? 'spiro-row-selected' : ''}`}
                        tabIndex={0}
                        onClick={() => setSelectedId((curr) => (curr === t.id ? null : t.id))}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) {
                            return;
                          }
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedId((curr) => (curr === t.id ? null : t.id));
                          }
                        }}
                      >
                        <td className="num">
                          <strong>#{t.numeroPedido ?? t.pedidoId}</strong>
                        </td>
                        <td>
                          <span className="spiro-primary-name">{t.descripcionProducto}</span>
                          <span className="spiro-secondary-meta">
                            {t.modeloNombre ?? 'Sin modelo vinculado'}
                          </span>
                        </td>
                        <td>{t.clienteDisplay}</td>
                        <td className="num">{formatDateShort(t.fechaEstimada)}</td>
                        <td>
                          <StatusBadge status={t.estado} />
                        </td>
                        <td
                          className="actions-col spiro-hide-on-split"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isPedidoCerrado(t) || t.estado === 'IMPRESO' ? (
                            <button
                              type="button"
                              className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                              onClick={() => setSelectedId(t.id)}
                            >
                              Ver
                            </button>
                          ) : t.estado === 'PENDIENTE' ? (
                            <button
                              type="button"
                              className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                              disabled={busy}
                              onClick={() => void handleStateChange(t.id, 'IMPRIMIENDO')}
                            >
                              Iniciar
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="spiro-btn spiro-btn--gold spiro-btn--sm"
                              disabled={busy}
                              onClick={() => void handleStateChange(t.id, 'IMPRESO')}
                            >
                              Marcar impreso
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div
          ref={detailSlotRef}
          className="spiro-detail-slot"
          aria-hidden={!isSplit}
        >
          <aside className="spiro-card spiro-detail-panel" aria-label="Detalle del trabajo">
            <div className="spiro-card-header">
              <div>
                <h2 className="spiro-card-title">
                  {selected
                    ? `${selected.descripcionProducto} (#${selected.numeroPedido ?? selected.pedidoId})`
                    : 'Detalle del trabajo'}
                </h2>
                <span className="spiro-secondary-meta">
                  {selected
                    ? `${selected.clienteDisplay} · Modelo: ${selected.modeloNombre ?? 'Sin modelo vinculado'}`
                    : '—'}
                </span>
              </div>

              <div className="spiro-detail-header-actions">
                {selected && (
                  <button
                    type="button"
                    className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                    onClick={() => setTechModalOpen(true)}
                  >
                    <EditIcon />
                    Editar registro
                  </button>
                )}
                <button
                  type="button"
                  className="spiro-btn-icon"
                  aria-label="Cerrar detalle"
                  onClick={() => setSelectedId(null)}
                >
                  <CloseIcon />
                </button>
              </div>
            </div>

            {selected && (
              <div className="spiro-card-body">
                {isPedidoCerrado(selected) && (
                  <p className="spiro-secondary-meta" style={{ marginTop: 0, marginBottom: 'var(--space-3)' }}>
                    Pedido concluido: los cambios de estado están bloqueados, pero podés editar el registro técnico.
                  </p>
                )}
                <div className="spiro-trabajos-actions-bar">
                  <button
                    type="button"
                    className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                    disabled={
                      isPedidoCerrado(selected) ||
                      Boolean(busyIds[selected.id]) ||
                      selected.estado === 'PENDIENTE'
                    }
                    onClick={() => void handleStateChange(selected.id, 'PENDIENTE')}
                  >
                    Volver a pendiente
                  </button>
                  <button
                    type="button"
                    className="spiro-btn spiro-btn--wine spiro-btn--sm"
                    disabled={
                      isPedidoCerrado(selected) ||
                      Boolean(busyIds[selected.id]) ||
                      selected.estado === 'IMPRIMIENDO'
                    }
                    onClick={() => void handleStateChange(selected.id, 'IMPRIMIENDO')}
                  >
                    Iniciar impresión
                  </button>
                  <button
                    type="button"
                    className="spiro-btn spiro-btn--gold spiro-btn--sm"
                    disabled={
                      isPedidoCerrado(selected) ||
                      Boolean(busyIds[selected.id]) ||
                      selected.estado === 'IMPRESO'
                    }
                    onClick={() => void handleStateChange(selected.id, 'IMPRESO')}
                  >
                    Marcar impreso
                  </button>
                </div>

                <div className="spiro-trabajo-specs-box">
                  <div className="spiro-trabajo-specs-head">
                    <strong>Estado actual</strong>
                    <StatusBadge status={selected.estado} />
                  </div>
                  <div className="spiro-secondary-meta">
                    Filamento: {selected.tipoFilamento ?? '—'} ·{' '}
                    {selected.cantidadFilamentoG !== null
                      ? selected.cantidadFilamentoG.toLocaleString('es-AR', { maximumFractionDigits: 2 })
                      : '—'}{' '}
                    g ·{' '}
                    {selected.horasImpresion !== null
                      ? selected.horasImpresion.toLocaleString('es-AR', { maximumFractionDigits: 2 })
                      : '—'}{' '}
                    h
                  </div>
                  <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {selected.resultadoBitacora && (
                      <StatusBadge status={selected.resultadoBitacora} />
                    )}
                    <span>{selected.notasTecnicas ?? 'Sin observaciones.'}</span>
                  </div>
                  {toSafeHttpUrl(selected.urlFotoResultado) && (
                    <a
                      href={toSafeHttpUrl(selected.urlFotoResultado) ?? undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="spiro-ext-link"
                      style={{ marginTop: 'var(--space-2)', display: 'inline-flex' }}
                    >
                      Ver foto
                    </a>
                  )}
                </div>

                <h3 className="spiro-section-subtitle">Bitácora del modelo</h3>
                {selected.modeloId === null ? (
                  <p className="spiro-secondary-meta">
                    Este ítem no tiene un modelo de biblioteca vinculado.
                  </p>
                ) : bitacoraLoading ? (
                  <ListSkeleton rows={3} label="Cargando bitácora..." />
                ) : bitacoraError ? (
                  <div className="spiro-alert" role="alert">
                    {bitacoraError}
                  </div>
                ) : bitacora.length === 0 ? (
                  <p className="spiro-secondary-meta">
                    Sin impresiones anteriores registradas para este modelo.
                  </p>
                ) : (
                  bitacora.map((entry) => (
                    <div key={entry.trabajoId} className="spiro-trabajo-bitacora-item">
                      <div className="spiro-trabajo-bitacora-top">
                        <span>
                          Pedido #{entry.numeroPedido ?? entry.pedidoId} · {entry.clienteDisplay} ·{' '}
                          {formatDateShort(entry.fechaFin ?? entry.createdAt)}
                        </span>
                        {entry.resultadoBitacora ? (
                          <StatusBadge status={entry.resultadoBitacora} />
                        ) : (
                          <span className="spiro-secondary-meta">Sin evaluar</span>
                        )}
                      </div>
                      <p className="spiro-trabajo-bitacora-note">
                        {entry.notasTecnicas ?? 'Sin notas técnicas.'}
                      </p>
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
            )}
          </aside>
        </div>
      </div>

      <TrabajoTechModal
        open={techModalOpen}
        trabajo={selected}
        onClose={() => setTechModalOpen(false)}
        onSaved={(updated) => {
          setTechModalOpen(false);
          setTrabajos((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          setBitacoraNonce((n) => n + 1);
          showToast('Registro técnico guardado.');
        }}
      />

      {toastMessage && (
        <div className="spiro-toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}
    </section>
  );
}
