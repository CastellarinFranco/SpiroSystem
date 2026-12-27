import { useEffect, useMemo, useRef, useState } from 'react';
import { type PageResponse } from '../../shared/api/client';
import { ConfirmDeleteModal } from '../../shared/components/ConfirmDeleteModal';
import { CloseIcon, EditIcon, FilterIcon, PlusIcon, SearchIcon } from '../../shared/components/Icons';
import { PaginationBar } from '../../shared/components/PaginationBar';
import { DetailSkeleton, TableSkeleton } from '../../shared/components/Skeleton';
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
import { ClientePedidoDetalleModal } from './ClientePedidoDetalleModal';
import {
  eliminarCliente,
  listarClientesPaginados,
  listarPedidosPorCliente,
  obtenerCliente,
} from './clientesApi';
import type { PedidoResumen } from '../pedidos/types';
import {
  type CanalContactoFiltro,
  type ClienteDetalle,
  type ClienteOrden,
  type ClienteResumen,
  getClienteDisplayName,
} from './types';
import './ClientesView.css';

interface ModalState {
  open: boolean;
  mode: 'create' | 'edit';
  initialValues?: Partial<ClienteFormInitialValues>;
}

const PAGE_SIZE = 10;

export function ClientesView() {
  const [page, setPage] = useState(0);
  const [pageData, setPageData] = useState<PageResponse<ClienteResumen>>({
    content: [],
    page: 0,
    size: PAGE_SIZE,
    totalElements: 0,
    totalPages: 0,
    first: true,
    last: true,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [detailNonce, setDetailNonce] = useState(0);

  // Filters
  const [filtroNombre, setFiltroNombre] = useState('');
  const [filtroWa, setFiltroWa] = useState('');
  const [filtroIg, setFiltroIg] = useState('');
  const [debouncedText, setDebouncedText] = useState({ nombre: '', wa: '', ig: '' });
  const [filtroCanal, setFiltroCanal] = useState<CanalContactoFiltro>('');
  const [orden, setOrden] = useState<ClienteOrden>('recientes');
  const [filtersOpenMobile, setFiltersOpenMobile] = useState(false);

  // Selection & Detail
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<ClienteDetalle | null>(null);
  const [pedidos, setPedidos] = useState<PedidoResumen[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [selectedPedidoResumen, setSelectedPedidoResumen] =
    useState<PedidoResumen | null>(null);

  // Modals & Toast
  const [formModal, setFormModal] = useState<ModalState>({ open: false, mode: 'create' });
  const [deleteTarget, setDeleteTarget] = useState<ClienteResumen | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const detailSlotRef = useRef<HTMLDivElement | null>(null);
  const editLoadingRef = useRef(false);
  const actionRequestIdRef = useRef(0);
  const { toastMessage, showToast } = useToast();

  useEffect(() => {
    return () => {
      actionRequestIdRef.current++;
    };
  }, []);

  useEffect(() => {
    if (!filtroNombre && !filtroWa && !filtroIg) {
      setDebouncedText({ nombre: '', wa: '', ig: '' });
      return;
    }
    const timer = globalThis.setTimeout(() => {
      setDebouncedText({ nombre: filtroNombre, wa: filtroWa, ig: filtroIg });
    }, 200);
    return () => globalThis.clearTimeout(timer);
  }, [filtroNombre, filtroWa, filtroIg]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);

    listarClientesPaginados(
      {
        page,
        size: PAGE_SIZE,
        nombre: debouncedText.nombre,
        whatsapp: debouncedText.wa,
        instagram: debouncedText.ig,
        canal: filtroCanal,
        orden,
      },
      controller.signal,
    )
      .then((res) => {
        if (controller.signal.aborted) {
          return;
        }
        if (res.content.length === 0 && page > 0 && res.totalElements > 0) {
          setPage(Math.max(0, res.totalPages - 1));
          return;
        }
        setPageData(res);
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
  }, [page, debouncedText, filtroCanal, orden, reloadNonce]);

  useEffect(() => {
    setSelectedPedidoResumen(null);
    if (selectedId === null) {
      setDetail(null);
      setPedidos([]);
      setDetailError(null);
      return;
    }
    const controller = new AbortController();
    if (detail?.id !== selectedId) {
      setDetail(null);
      setPedidos([]);
    }
    setDetailLoading(true);
    setDetailError(null);

    Promise.all([
      obtenerCliente(selectedId, controller.signal),
      listarPedidosPorCliente(selectedId, controller.signal),
    ])
      .then(([clienteDetail, clienteOrders]) => {
        if (controller.signal.aborted) {
          return;
        }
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
  }, [selectedId, detailNonce]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filtroNombre.trim()) count++;
    if (filtroWa.trim()) count++;
    if (filtroIg.trim()) count++;
    if (filtroCanal) count++;
    return count;
  }, [filtroCanal, filtroIg, filtroNombre, filtroWa]);

  const filteredClientes = pageData.content;

  const clearFilters = () => {
    setPage(0);
    setFiltroNombre('');
    setFiltroWa('');
    setFiltroIg('');
    setFiltroCanal('');
    setOrden('recientes');
  };

  const handleOpenEdit = async (resumen: ClienteResumen) => {
    if (editLoadingRef.current) {
      return;
    }
    const reqId = ++actionRequestIdRef.current;
    let source: ClienteDetalle | ClienteResumen = resumen;
    let notas = '';

    if (detail && detail.id === resumen.id) {
      source = detail;
      notas = detail.notas ?? '';
    } else {
      editLoadingRef.current = true;
      try {
        const fetched = await obtenerCliente(resumen.id);
        if (actionRequestIdRef.current !== reqId) {
          return;
        }
        source = fetched;
        notas = fetched.notas ?? '';
      } catch (err: unknown) {
        if (actionRequestIdRef.current !== reqId) {
          return;
        }
        showToast(
          extractHumanErrorMessage(
            err,
            'No se pudo cargar el cliente para editar. Intentá nuevamente.',
          ),
        );
        return;
      } finally {
        editLoadingRef.current = false;
      }
    }

    if (actionRequestIdRef.current !== reqId) {
      return;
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
    if (formModal.mode === 'create') {
      setPage(0);
    }
    if (saved.id !== selectedId) {
      setPedidos([]);
      setSelectedPedidoResumen(null);
    }
    setDetail(saved);
    setSelectedId(saved.id);
    setFormModal({ open: false, mode: 'create' });
    setReloadNonce((n) => n + 1);
    setDetailNonce((n) => n + 1);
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
      if (selectedId === deleteTarget.id) {
        setSelectedId(null);
      }
      setDeleteTarget(null);
      setReloadNonce((n) => n + 1);
      showToast('Cliente eliminado.');
    } catch (error: unknown) {
      setDeleteError(extractHumanErrorMessage(error, 'No se pudo eliminar el cliente.'));
    } finally {
      setDeleteBusy(false);
    }
  };

  const isSplit =
    selectedId !== null &&
    (filteredClientes.some((c) => c.id === selectedId) || detail?.id === selectedId || detailLoading);

  useEffect(() => {
    if (detailSlotRef.current) {
      detailSlotRef.current.inert = !isSplit;
    }
  }, [isSplit]);
  const shownDetail = detail && detail.id === selectedId ? detail : filteredClientes.find((c) => c.id === selectedId) ?? detail;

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
          onClick={() => {
            actionRequestIdRef.current++;
            setFormModal({ open: true, mode: 'create' });
          }}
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
                  onChange={(e) => {
                    setPage(0);
                    setFiltroNombre(e.target.value);
                  }}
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
                onChange={(e) => {
                  setPage(0);
                  setFiltroWa(e.target.value);
                }}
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
                onChange={(e) => {
                  setPage(0);
                  setFiltroIg(e.target.value);
                }}
              />
            </div>

            <div className="spiro-field">
              <label htmlFor="f-cliente-canal">Canal de contacto</label>
              <select
                id="f-cliente-canal"
                className="spiro-select"
                value={filtroCanal}
                onChange={(e) => {
                  setPage(0);
                  setFiltroCanal(e.target.value as CanalContactoFiltro);
                }}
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
                  onChange={(e) => {
                    setPage(0);
                    setOrden(e.target.value as ClienteOrden);
                  }}
                >
                  <option value="recientes">Más recientes</option>
                  <option value="az">Nombre (A–Z)</option>
                  <option value="za">Nombre (Z–A)</option>
                </select>
              </div>
              <span className="spiro-results-count">
                {`Mostrando ${filteredClientes.length} de ${pageData.totalElements} clientes`}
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
            <TableSkeleton rows={6} columns={4} label="Cargando clientes..." />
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
              <strong>{activeFilterCount === 0 ? 'Todavía no hay clientes' : 'No encontramos clientes'}</strong>
              <span>
                {activeFilterCount === 0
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
            <>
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
                        tabIndex={0}
                        onClick={() => setSelectedId((curr) => (curr === cliente.id ? null : cliente.id))}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) {
                            return;
                          }
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedId((curr) => (curr === cliente.id ? null : cliente.id));
                          }
                        }}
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
            <PaginationBar
              page={page}
              size={PAGE_SIZE}
              totalElements={pageData.totalElements}
              totalPages={pageData.totalPages}
              loading={loading}
              itemLabel="clientes"
              onPageChange={setPage}
            />
            </>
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
                <DetailSkeleton kpiCount={2} rows={3} label="Cargando detalle del cliente..." />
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

                  <div className="spiro-historial-header">
                    <h3 className="spiro-section-subtitle" style={{ margin: 0 }}>
                      Historial de pedidos
                    </h3>
                    {pedidos.length > 0 && (
                      <span className="spiro-secondary-meta" style={{ marginTop: 0 }}>
                        Tocá un pedido para ver productos y pagos
                      </span>
                    )}
                  </div>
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
                            <th className="actions-col" />
                          </tr>
                        </thead>
                        <tbody>
                          {pedidos.map((pedido) => {
                            const displayNum = pedido.numeroPedido ?? pedido.id;
                            return (
                              <tr
                                key={pedido.id}
                                className="spiro-cliente-pedido-row"
                                onClick={() => setSelectedPedidoResumen(pedido)}
                              >
                                <td className="num">
                                  <strong>#{displayNum}</strong>
                                </td>
                                <td className="num">{formatDateShort(pedido.fechaEstimada)}</td>
                                <td>
                                  <StatusBadge status={pedido.estado} />
                                </td>
                                <td className="num">{formatMoney(pedido.montoTotal)}</td>
                                <td className="actions-col">
                                  <button
                                    type="button"
                                    className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                                    aria-label={`Ver detalle del pedido #${displayNum}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setSelectedPedidoResumen(pedido);
                                    }}
                                  >
                                    Ver
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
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

      <ClientePedidoDetalleModal
        open={selectedPedidoResumen !== null}
        pedidoResumen={selectedPedidoResumen}
        onClose={() => setSelectedPedidoResumen(null)}
      />

      {toastMessage && (
        <div className="spiro-toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}
    </section>
  );
}
