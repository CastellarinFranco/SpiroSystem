import { useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmDeleteModal } from '../../shared/components/ConfirmDeleteModal';
import { CloseIcon, EditIcon, FilterIcon, PlusIcon, SearchIcon } from '../../shared/components/Icons';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { useToast } from '../../shared/hooks/useToast';
import {
  extractHumanErrorMessage,
  formatDateShort,
  formatMoney,
} from '../../shared/utils/formatters';
import {
  ClienteFormModal,
  type ClienteFormInitialValues,
} from './ClienteFormModal';
import {
  eliminarCliente,
  listarClientes,
  listarPedidosPorCliente,
  obtenerCliente,
} from './clientesApi';
import {
  type CanalContactoFiltro,
  type ClienteDetalle,
  type ClienteOrden,
  type ClienteResumen,
  type PedidoResumenCliente,
  getClienteDisplayName,
} from './types';
import './ClientesView.css';

interface ModalState {
  open: boolean;
  mode: 'create' | 'edit';
  initialValues?: Partial<ClienteFormInitialValues>;
}

export function ClientesView() {
  const [clientes, setClientes] = useState<ClienteResumen[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Filters
  const [filtroNombre, setFiltroNombre] = useState('');
  const [filtroWa, setFiltroWa] = useState('');
  const [filtroIg, setFiltroIg] = useState('');
  const [filtroCanal, setFiltroCanal] = useState<CanalContactoFiltro>('');
  const [orden, setOrden] = useState<ClienteOrden>('recientes');
  const [filtersOpenMobile, setFiltersOpenMobile] = useState(false);

  // Selection & Detail
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<ClienteDetalle | null>(null);
  const [pedidos, setPedidos] = useState<PedidoResumenCliente[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Modals & Toast
  const [formModal, setFormModal] = useState<ModalState>({ open: false, mode: 'create' });
  const [deleteTarget, setDeleteTarget] = useState<ClienteResumen | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const detailSlotRef = useRef<HTMLDivElement | null>(null);
  const { toastMessage, showToast } = useToast();

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);

    listarClientes(undefined, controller.signal)
      .then((list) => {
        setClientes(list);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
          return;
        }
        setLoadError(extractHumanErrorMessage(error, 'No se pudieron cargar los clientes.'));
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

  useEffect(() => {
    if (selectedId === null) {
      return;
    }
    const controller = new AbortController();
    setDetailLoading(true);
    setDetailError(null);

    Promise.all([
      obtenerCliente(selectedId, controller.signal),
      listarPedidosPorCliente(selectedId, controller.signal),
    ])
      .then(([clienteDetail, clienteOrders]) => {
        setDetail(clienteDetail);
        setPedidos(clienteOrders);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error instanceof DOMException && error.name === 'AbortError')) {
          return;
        }
        setDetailError(extractHumanErrorMessage(error, 'No se pudo cargar el detalle del cliente.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setDetailLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [selectedId, reloadNonce]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filtroNombre.trim()) count++;
    if (filtroWa.trim()) count++;
    if (filtroIg.trim()) count++;
    if (filtroCanal) count++;
    return count;
  }, [filtroCanal, filtroIg, filtroNombre, filtroWa]);

  const filteredClientes = useMemo(() => {
    const qNombre = filtroNombre.trim().toLowerCase();
    const qWa = filtroWa.trim().toLowerCase();
    const qIg = filtroIg.trim().toLowerCase();

    const matches = clientes.filter((c) => {
      if (qNombre) {
        const haystack = `${c.nombreCompleto ?? ''} ${c.apodo ?? ''}`.toLowerCase();
        if (!haystack.includes(qNombre)) {
          return false;
        }
      }
      if (qWa && !(c.whatsapp ?? '').toLowerCase().includes(qWa)) {
        return false;
      }
      if (qIg && !(c.instagram ?? '').toLowerCase().includes(qIg)) {
        return false;
      }
      const hasWa = Boolean(c.whatsapp && c.whatsapp.trim().length > 0);
      const hasIg = Boolean(c.instagram && c.instagram.trim().length > 0);
      if (filtroCanal === 'whatsapp' && !hasWa) return false;
      if (filtroCanal === 'instagram' && !hasIg) return false;
      if (filtroCanal === 'ambos' && !(hasWa && hasIg)) return false;
      if (filtroCanal === 'sin_contacto' && (hasWa || hasIg)) return false;
      return true;
    });

    const sorted = [...matches];
    sorted.sort((a, b) => {
      if (orden === 'az') {
        return getClienteDisplayName(a).localeCompare(getClienteDisplayName(b), 'es');
      }
      if (orden === 'za') {
        return getClienteDisplayName(b).localeCompare(getClienteDisplayName(a), 'es');
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
    return sorted;
  }, [clientes, filtroCanal, filtroIg, filtroNombre, filtroWa, orden]);

  const clearFilters = () => {
    setFiltroNombre('');
    setFiltroWa('');
    setFiltroIg('');
    setFiltroCanal('');
    setOrden('recientes');
  };

  const handleOpenEdit = async (resumen: ClienteResumen) => {
    let source: ClienteDetalle | ClienteResumen = resumen;
    let notas = '';

    if (detail && detail.id === resumen.id) {
      source = detail;
      notas = detail.notas ?? '';
    } else {
      try {
        const fetched = await obtenerCliente(resumen.id);
        source = fetched;
        notas = fetched.notas ?? '';
      } catch {
        // Fallback to summary values if detail lookup fails silently
      }
    }

    setFormModal({
      open: true,
      mode: 'edit',
      initialValues: {
        id: source.id,
        nombreCompleto: source.nombreCompleto ?? '',
        apodo: source.apodo ?? '',
        whatsapp: source.whatsapp ?? '',
        instagram: source.instagram ?? '',
        notas,
      },
    });
  };

  const handleSavedCliente = (saved: ClienteDetalle) => {
    const summary: ClienteResumen = {
      id: saved.id,
      nombreCompleto: saved.nombreCompleto,
      apodo: saved.apodo,
      whatsapp: saved.whatsapp,
      instagram: saved.instagram,
      createdAt: saved.createdAt,
    };

    setClientes((prev) => {
      const exists = prev.some((c) => c.id === saved.id);
      return exists ? prev.map((c) => (c.id === saved.id ? summary : c)) : [summary, ...prev];
    });
    setDetail(saved);
    setSelectedId(saved.id);
    setFormModal({ open: false, mode: 'create' });
    showToast(formModal.mode === 'edit' ? 'Cambios guardados en el cliente.' : 'Cliente agregado correctamente.');
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await eliminarCliente(deleteTarget.id);
      setClientes((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      if (selectedId === deleteTarget.id) {
        setSelectedId(null);
      }
      setDeleteTarget(null);
      showToast('Cliente eliminado.');
    } catch (error: unknown) {
      setDeleteError(extractHumanErrorMessage(error, 'No se pudo eliminar el cliente.'));
    } finally {
      setDeleteBusy(false);
    }
  };

  const isSplit = selectedId !== null && clientes.some((c) => c.id === selectedId);

  useEffect(() => {
    if (detailSlotRef.current) {
      detailSlotRef.current.inert = !isSplit;
    }
  }, [isSplit]);
  const shownDetail = detail && detail.id === selectedId ? detail : clientes.find((c) => c.id === selectedId) ?? detail;

  const detailMetaParts: string[] = [];
  if (shownDetail?.nombreCompleto && shownDetail.apodo) {
    detailMetaParts.push(`Apodo: ${shownDetail.apodo}`);
  }
  if (shownDetail?.whatsapp) {
    detailMetaParts.push(shownDetail.whatsapp);
  }
  if (shownDetail?.instagram) {
    detailMetaParts.push(shownDetail.instagram);
  }

  return (
    <section aria-label="Clientes">
      <div className="spiro-view-header">
        <h1 className="spiro-view-title">Clientes</h1>
        <button
          type="button"
          className="spiro-btn spiro-btn--wine"
          onClick={() => setFormModal({ open: true, mode: 'create' })}
        >
          <PlusIcon />
          Nuevo cliente
        </button>
      </div>

      <button
        type="button"
        className="spiro-btn spiro-btn--neutral spiro-filters-toggle"
        aria-expanded={filtersOpenMobile}
        aria-controls="clientes-filters-card"
        onClick={() => setFiltersOpenMobile((prev) => !prev)}
      >
        <FilterIcon />
        Filtros
        {activeFilterCount > 0 && <span className="spiro-filters-badge">{activeFilterCount}</span>}
      </button>

      <section
        id="clientes-filters-card"
        className={`spiro-card spiro-filters-card ${filtersOpenMobile ? '' : 'spiro-filters-card--collapsed'}`}
        aria-label="Filtros de clientes"
      >
        <div className="spiro-filters-body">
          <div className="spiro-filters-grid">
            <div className="spiro-field">
              <label htmlFor="f-cliente-nombre">Nombre o apodo</label>
              <div className="spiro-input-icon-wrap">
                <SearchIcon />
                <input
                  id="f-cliente-nombre"
                  className="spiro-input"
                  type="search"
                  placeholder="Ej: Ana, Anita..."
                  value={filtroNombre}
                  onChange={(e) => setFiltroNombre(e.target.value)}
                />
              </div>
            </div>

            <div className="spiro-field">
              <label htmlFor="f-cliente-wa">WhatsApp</label>
              <input
                id="f-cliente-wa"
                className="spiro-input"
                type="search"
                placeholder="Ej: 351 444..."
                value={filtroWa}
                onChange={(e) => setFiltroWa(e.target.value)}
              />
            </div>

            <div className="spiro-field">
              <label htmlFor="f-cliente-ig">Instagram</label>
              <input
                id="f-cliente-ig"
                className="spiro-input"
                type="search"
                placeholder="Ej: @anita.3d"
                value={filtroIg}
                onChange={(e) => setFiltroIg(e.target.value)}
              />
            </div>

            <div className="spiro-field">
              <label htmlFor="f-cliente-canal">Canal de contacto</label>
              <select
                id="f-cliente-canal"
                className="spiro-select"
                value={filtroCanal}
                onChange={(e) => setFiltroCanal(e.target.value as CanalContactoFiltro)}
              >
                <option value="">Todos</option>
                <option value="whatsapp">Con WhatsApp</option>
                <option value="instagram">Con Instagram</option>
                <option value="ambos">Con WhatsApp e Instagram</option>
                <option value="sin_contacto">Sin contacto cargado</option>
              </select>
            </div>
          </div>

          <div className="spiro-filters-footer">
            <div className="spiro-filters-footer-left">
              <div className="spiro-inline-sort">
                <label htmlFor="f-cliente-orden">Ordenar por</label>
                <select
                  id="f-cliente-orden"
                  className="spiro-select spiro-select--compact"
                  value={orden}
                  onChange={(e) => setOrden(e.target.value as ClienteOrden)}
                >
                  <option value="recientes">Más recientes</option>
                  <option value="az">Nombre (A–Z)</option>
                  <option value="za">Nombre (Z–A)</option>
                </select>
              </div>
              <span className="spiro-results-count">
                {`Mostrando ${filteredClientes.length} de ${clientes.length} clientes`}
              </span>
            </div>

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
            <div className="spiro-clientes-loading" role="status">
              Cargando clientes...
            </div>
          ) : loadError ? (
            <div className="spiro-clientes-error" role="alert">
              <span>{loadError}</span>
              <button
                type="button"
                className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                Reintentar
              </button>
            </div>
          ) : filteredClientes.length === 0 ? (
            <div className="spiro-empty-state">
              <SearchIcon size={28} />
              <strong>{clientes.length === 0 ? 'Todavía no hay clientes' : 'No encontramos clientes'}</strong>
              <span>
                {clientes.length === 0
                  ? 'Agregá el primer cliente para empezar a registrar pedidos.'
                  : 'Probá ajustando los filtros de búsqueda.'}
              </span>
              {activeFilterCount > 0 && (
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
            <div className="spiro-table-wrap">
              <table className="spiro-table">
                <thead>
                  <tr>
                    <th>Cliente</th>
                    <th>WhatsApp</th>
                    <th>Instagram</th>
                    <th className="actions-col spiro-hide-on-split">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClientes.map((cliente) => {
                    const isSelected = cliente.id === selectedId;
                    const primary = getClienteDisplayName(cliente);
                    const sub =
                      cliente.nombreCompleto && cliente.apodo
                        ? `Apodo: ${cliente.apodo}`
                        : !cliente.nombreCompleto && cliente.apodo
                          ? 'Apodo'
                          : null;

                    return (
                      <tr
                        key={cliente.id}
                        className={`spiro-row-selectable ${isSelected ? 'spiro-row-selected' : ''}`}
                        onClick={() => setSelectedId((curr) => (curr === cliente.id ? null : cliente.id))}
                      >
                        <td>
                          <span className="spiro-primary-name">{primary}</span>
                          {sub && <span className="spiro-secondary-meta">{sub}</span>}
                        </td>
                        <td className="num">
                          {cliente.whatsapp ? cliente.whatsapp : <span className="spiro-muted-dash">—</span>}
                        </td>
                        <td>
                          {cliente.instagram ? cliente.instagram : <span className="spiro-muted-dash">—</span>}
                        </td>
                        <td className="actions-col spiro-hide-on-split">
                          <div className="spiro-row-actions">
                            <button
                              type="button"
                              className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedId(cliente.id);
                              }}
                            >
                              Ver
                            </button>
                            <button
                              type="button"
                              className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                void handleOpenEdit(cliente);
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
                                setDeleteTarget(cliente);
                              }}
                            >
                              Eliminar
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div ref={detailSlotRef} className="spiro-detail-slot" aria-hidden={!isSplit}>
          <aside className="spiro-card spiro-detail-panel" aria-label="Detalle del cliente seleccionado">
            <div className="spiro-card-header">
              <div>
                <h2 className="spiro-card-title">
                  {shownDetail ? getClienteDisplayName(shownDetail) : '—'}
                </h2>
                <span className="spiro-secondary-meta">
                  {detailMetaParts.length > 0 ? detailMetaParts.join(' · ') : 'Sin datos de contacto'}
                </span>
              </div>
              <div className="spiro-detail-header-actions">
                <button
                  type="button"
                  className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                  onClick={() => {
                    if (shownDetail) {
                      void handleOpenEdit(shownDetail);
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
                    if (shownDetail) {
                      setDeleteError(null);
                      setDeleteTarget(shownDetail);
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
              {detailLoading ? (
                <p className="spiro-secondary-meta" role="status">
                  Cargando detalle del cliente...
                </p>
              ) : detailError ? (
                <div className="spiro-alert" role="alert">
                  {detailError}
                </div>
              ) : (
                <>
                  <div className="spiro-kpi-row">
                    <div className="spiro-kpi-box">
                      <span className="spiro-kpi-label">Pedidos realizados</span>
                      <span className="spiro-kpi-value">
                        {detail && detail.id === selectedId ? detail.cantidadPedidos : 0}
                      </span>
                    </div>
                    <div className="spiro-kpi-box">
                      <span className="spiro-kpi-label">Total histórico</span>
                      <span className="spiro-kpi-value">
                        {formatMoney(detail && detail.id === selectedId ? detail.totalGastado : 0)}
                      </span>
                    </div>
                  </div>

                  {detail && detail.id === selectedId && detail.notas && (
                    <p className="spiro-detail-notes">
                      <strong>Notas:</strong> {detail.notas}
                    </p>
                  )}

                  <h3 className="spiro-section-subtitle">Historial de pedidos</h3>
                  {pedidos.length === 0 ? (
                    <p className="spiro-secondary-meta">
                      Este cliente todavía no tiene pedidos registrados.
                    </p>
                  ) : (
                    <div className="spiro-table-wrap">
                      <table className="spiro-table">
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Entrega est.</th>
                            <th>Estado</th>
                            <th className="num">Total</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pedidos.map((pedido) => (
                            <tr key={pedido.id}>
                              <td className="num">
                                <strong>#{pedido.numeroPedido ?? pedido.id}</strong>
                              </td>
                              <td className="num">{formatDateShort(pedido.fechaEstimada)}</td>
                              <td>
                                <StatusBadge status={pedido.estado} />
                              </td>
                              <td className="num">{formatMoney(pedido.montoTotal)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              )}
            </div>
          </aside>
        </div>
      </div>

      <ClienteFormModal
        open={formModal.open}
        mode={formModal.mode}
        initialValues={formModal.initialValues}
        onClose={() => setFormModal((prev) => ({ ...prev, open: false }))}
        onSaved={handleSavedCliente}
      />

      <ConfirmDeleteModal
        open={deleteTarget !== null}
        title={deleteTarget ? `¿Eliminar a ${getClienteDisplayName(deleteTarget)}?` : '¿Eliminar cliente?'}
        description="Dejará de aparecer en el listado de clientes."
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
