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
import { CambiarEstadoPedidoModal } from './CambiarEstadoPedidoModal';
import { EntregarPedidoModal } from './EntregarPedidoModal';
import { PagoFormModal } from './PagoFormModal';
import {
  formatMedioPagoLabel,
  isPedidoAtrasado,
  matchesQuickFilterClient,
} from './pedidoHelpers';
import { PedidoFormView } from './PedidoFormView';
import {
  actualizarEstadoProducto,
  anularPago,
  eliminarPedido,
  listarPagos,
  listarPedidos,
  obtenerPedido,
} from './pedidosApi';
import type {
  EstadoPedido,
  EstadoProducto,
  FiltroRapidoPedido,
  PagoPedido,
  PedidoDetalle,
  PedidoResumen,
} from './types';
import './PedidosView.css';

const QUICK_FILTER_DEFS: ReadonlyArray<{ key: FiltroRapidoPedido; label: string }> = [
  { key: 'ALL', label: 'Todos' },
  { key: 'EN_CONSULTA', label: 'Solicitados' },
  { key: 'POR_IMPRIMIR', label: 'Por imprimir' },
  { key: 'SALDO_PENDIENTE', label: 'Con saldo pendiente' },
  { key: 'ENTREGAS_SEMANA', label: 'Entregas de la semana' },
  { key: 'ATRASADOS', label: 'Atrasados' },
];

type SaldoFiltro = '' | 'con_saldo' | 'saldado';

export function PedidosView() {
  const [pedidos, setPedidos] = useState<PedidoResumen[]>([]);
  const [allPedidosForCounts, setAllPedidosForCounts] = useState<PedidoResumen[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Filters
  const [quickFilter, setQuickFilter] = useState<FiltroRapidoPedido>('ALL');
  const [filtroQ, setFiltroQ] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<EstadoPedido | ''>('');
  const [filtroSaldo, setFiltroSaldo] = useState<SaldoFiltro>('');
  const [filtroMedio, setFiltroMedio] = useState('');
  const [filtersOpenMobile, setFiltersOpenMobile] = useState(false);

  // Selection & Detail
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<PedidoDetalle | null>(null);
  const [pagos, setPagos] = useState<PagoPedido[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailNonce, setDetailNonce] = useState(0);

  // Dedicated form view
  const [formPageState, setFormPageState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    initialOrder: PedidoDetalle | null;
  }>({ open: false, mode: 'create', initialOrder: null });

  // Modals
  const [cambiarEstadoTarget, setCambiarEstadoTarget] = useState<PedidoDetalle | null>(null);
  const [entregarTarget, setEntregarTarget] = useState<PedidoDetalle | null>(null);
  const [pagoTarget, setPagoTarget] = useState<PedidoDetalle | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PedidoDetalle | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const detailSlotRef = useRef<HTMLDivElement | null>(null);
  const { toastMessage, showToast } = useToast();

  // Keep full list counts when viewing ALL without backend filters
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);

    listarPedidos(
      {
        ...(quickFilter !== 'ALL' ? { filtro: quickFilter } : {}),
        ...(filtroEstado ? { estado: filtroEstado } : {}),
        ...(filtroQ.trim() ? { q: filtroQ.trim() } : {}),
      },
      controller.signal,
    )
      .then((list) => {
        setPedidos(list);
        if (quickFilter === 'ALL' && !filtroEstado && !filtroQ.trim()) {
          setAllPedidosForCounts(list);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setLoadError(extractHumanErrorMessage(err, 'No se pudieron cargar los pedidos.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [quickFilter, filtroEstado, filtroQ, reloadNonce]);

  useEffect(() => {
    if (selectedId === null) {
      setDetail(null);
      setPagos([]);
      setDetailError(null);
      return;
    }

    const controller = new AbortController();
    setDetailLoading(true);
    setDetailError(null);

    Promise.all([
      obtenerPedido(selectedId, controller.signal),
      listarPagos(selectedId, controller.signal),
    ])
      .then(([pedidoDetail, pagosList]) => {
        setDetail(pedidoDetail);
        setPagos(pagosList);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setDetailError(extractHumanErrorMessage(err, 'No se pudo cargar el detalle del pedido.'));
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

  const visiblePedidos = useMemo(() => {
    return pedidos.filter((p) => {
      if (
        filtroSaldo === 'con_saldo' &&
        !(p.montoTotal === null || p.montoPagado < p.montoTotal)
      ) {
        return false;
      }
      if (
        filtroSaldo === 'saldado' &&
        !(p.montoTotal !== null && p.montoPagado >= p.montoTotal)
      ) {
        return false;
      }
      if (filtroMedio && p.medioPago !== filtroMedio) {
        return false;
      }
      return true;
    });
  }, [pedidos, filtroSaldo, filtroMedio]);

  const quickCounts = useMemo(() => {
    const base = allPedidosForCounts.length > 0 ? allPedidosForCounts : pedidos;
    const map: Record<FiltroRapidoPedido, number> = {
      ALL: base.length,
      EN_CONSULTA: 0,
      POR_IMPRIMIR: 0,
      SALDO_PENDIENTE: 0,
      ENTREGAS_SEMANA: 0,
      ATRASADOS: 0,
    };
    for (const item of base) {
      for (const def of QUICK_FILTER_DEFS) {
        if (def.key !== 'ALL' && matchesQuickFilterClient(item, def.key)) {
          map[def.key] += 1;
        }
      }
    }
    return map;
  }, [allPedidosForCounts, pedidos]);

  const activeFiltersCount =
    (filtroQ.trim() ? 1 : 0) +
    (filtroEstado ? 1 : 0) +
    (filtroSaldo ? 1 : 0) +
    (filtroMedio ? 1 : 0);

  const refreshAll = (nextSelectedId?: number | null) => {
    if (nextSelectedId !== undefined) {
      setSelectedId(nextSelectedId);
    }
    setReloadNonce((n) => n + 1);
    setDetailNonce((n) => n + 1);
  };

  const openOrderForAction = async (
    id: number,
    onLoaded: (loaded: PedidoDetalle) => void,
  ) => {
    if (detail && detail.id === id) {
      onLoaded(detail);
      return;
    }
    try {
      const loaded = await obtenerPedido(id);
      onLoaded(loaded);
    } catch (err: unknown) {
      showToast(extractHumanErrorMessage(err, 'No se pudo cargar el pedido.'));
    }
  };

  const handleProductoEstadoChange = async (
    pedidoId: number,
    productoId: number,
    estadoProducto: EstadoProducto,
  ) => {
    try {
      const updated = await actualizarEstadoProducto(pedidoId, productoId, estadoProducto);
      setDetail(updated);
      setReloadNonce((n) => n + 1);
      showToast('Estado del producto actualizado.');
    } catch (err: unknown) {
      showToast(extractHumanErrorMessage(err, 'No se pudo actualizar el producto.'));
    }
  };

  const handleVoidPago = async (pedidoId: number, pagoId: number) => {
    try {
      await anularPago(pedidoId, pagoId);
      refreshAll(pedidoId);
      showToast('Pago anulado y saldo recalculado.');
    } catch (err: unknown) {
      showToast(extractHumanErrorMessage(err, 'No se pudo anular el pago.'));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) {
      return;
    }
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await eliminarPedido(deleteTarget.id);
      const deletedNumber = deleteTarget.numeroPedido;
      setDeleteTarget(null);
      if (selectedId === deleteTarget.id) {
        setSelectedId(null);
      }
      refreshAll();
      showToast(`Pedido #${deletedNumber} eliminado.`);
    } catch (err: unknown) {
      setDeleteError(extractHumanErrorMessage(err, 'No se pudo eliminar el pedido.'));
    } finally {
      setDeleteBusy(false);
    }
  };

  const isSplit = selectedId !== null;
  const detailClosed = detail?.estado === 'CANCELADO' || detail?.estado === 'ENTREGADO';

  useEffect(() => {
    if (detailSlotRef.current) {
      detailSlotRef.current.inert = !isSplit;
    }
  }, [isSplit]);

  if (formPageState.open) {
    return (
      <>
        <PedidoFormView
          mode={formPageState.mode}
          initialOrder={formPageState.initialOrder}
          onCancel={() => setFormPageState({ open: false, mode: 'create', initialOrder: null })}
          onSaved={(saved) => {
            const wasEdit = formPageState.mode === 'edit';
            setFormPageState({ open: false, mode: 'create', initialOrder: null });
            refreshAll(saved.id);
            showToast(
              wasEdit
                ? `Cambios guardados en el pedido #${saved.numeroPedido}.`
                : `Pedido #${saved.numeroPedido} guardado.`,
            );
          }}
        />
        {toastMessage && (
          <div className="spiro-toast" role="status" aria-live="polite">
            {toastMessage}
          </div>
        )}
      </>
    );
  }

  return (
    <section aria-label="Pedidos">
      <div className="spiro-view-header">
        <h1 className="spiro-view-title">Pedidos</h1>
        <button
          type="button"
          className="spiro-btn spiro-btn--wine"
          onClick={() =>
            setFormPageState({ open: true, mode: 'create', initialOrder: null })
          }
        >
          <PlusIcon />
          Nuevo pedido
        </button>
      </div>

      <div className="spiro-quick-pills" role="group" aria-label="Vistas rápidas de pedidos">
        {QUICK_FILTER_DEFS.map((pill) => {
          const active = quickFilter === pill.key;
          return (
            <button
              key={pill.key}
              type="button"
              className={`spiro-quick-pill ${active ? 'spiro-quick-pill--active' : ''}`}
              onClick={() => setQuickFilter(pill.key)}
            >
              <span>{pill.label}</span>
              <span className="spiro-pill-count">{quickCounts[pill.key]}</span>
            </button>
          );
        })}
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
        aria-label="Filtros de pedidos"
      >
        <div className="spiro-filters-body">
          <div className="spiro-filters-grid">
            <div className="spiro-field">
              <label htmlFor="f-p-q">Buscar</label>
              <div className="spiro-input-icon-wrap">
                <SearchIcon />
                <input
                  id="f-p-q"
                  className="spiro-input"
                  type="search"
                  placeholder="N°, cliente o producto..."
                  value={filtroQ}
                  onChange={(e) => setFiltroQ(e.target.value)}
                />
              </div>
            </div>

            <div className="spiro-field">
              <label htmlFor="f-p-estado">Estado</label>
              <select
                id="f-p-estado"
                className="spiro-select"
                value={filtroEstado}
                onChange={(e) => setFiltroEstado(e.target.value as EstadoPedido | '')}
              >
                <option value="">Todos</option>
                <option value="SOLICITADO">Solicitado</option>
                <option value="PENDIENTE_IMPRESION">Pendiente de impresión</option>
                <option value="REALIZADO">Realizado</option>
                <option value="ENTREGADO">Entregado</option>
                <option value="CANCELADO">Cancelado</option>
              </select>
            </div>

            <div className="spiro-field">
              <label htmlFor="f-p-saldo">Saldo</label>
              <select
                id="f-p-saldo"
                className="spiro-select"
                value={filtroSaldo}
                onChange={(e) => setFiltroSaldo(e.target.value as SaldoFiltro)}
              >
                <option value="">Todos</option>
                <option value="con_saldo">Con saldo pendiente</option>
                <option value="saldado">Saldado</option>
              </select>
            </div>

            <div className="spiro-field">
              <label htmlFor="f-p-medio">Medio de pago</label>
              <select
                id="f-p-medio"
                className="spiro-select"
                value={filtroMedio}
                onChange={(e) => setFiltroMedio(e.target.value)}
              >
                <option value="">Todos</option>
                <option value="EFECTIVO">Efectivo</option>
                <option value="TRANSFERENCIA">Transferencia</option>
                <option value="MIXTO">Mixto</option>
              </select>
            </div>
          </div>

          <div className="spiro-filters-footer">
            <span className="spiro-results-count">
              Mostrando {visiblePedidos.length} de {pedidos.length} pedidos
            </span>
            <button
              type="button"
              className="spiro-btn spiro-btn--ghost spiro-btn--sm"
              onClick={() => {
                setQuickFilter('ALL');
                setFiltroQ('');
                setFiltroEstado('');
                setFiltroSaldo('');
                setFiltroMedio('');
              }}
            >
              Limpiar filtros
            </button>
          </div>
        </div>
      </section>

      <div
        className={`spiro-workspace-grid ${isSplit ? 'spiro-workspace-grid--split' : ''}`}
        data-testid="pedidos-workspace"
      >
        <div className="spiro-card">
          {loading ? (
            <div className="spiro-pedidos-state-msg">Cargando pedidos...</div>
          ) : loadError ? (
            <div className="spiro-pedidos-state-msg">
              <p>{loadError}</p>
              <button
                type="button"
                className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                onClick={() => setReloadNonce((n) => n + 1)}
              >
                Reintentar
              </button>
            </div>
          ) : visiblePedidos.length === 0 ? (
            <div className="spiro-empty-state">
              <strong>No hay pedidos para mostrar</strong>
              <span>Probá cambiando los filtros o cargá un pedido nuevo.</span>
            </div>
          ) : (
            <div className="spiro-table-wrap">
              <table className="spiro-table">
                <thead>
                  <tr>
                    <th>N°</th>
                    <th>Cliente / Ítems</th>
                    <th className="num">Entrega est.</th>
                    <th className="num spiro-hide-on-split">Seña</th>
                    <th className="num">Total</th>
                    <th className="num spiro-hide-on-split">Saldo</th>
                    <th>Estado</th>
                    <th className="spiro-entregado-cell spiro-hide-on-split">Entregado</th>
                    <th className="actions-col spiro-hide-on-split">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePedidos.map((p) => {
                    const selected = p.id === selectedId;
                    const closed = p.estado === 'ENTREGADO' || p.estado === 'CANCELADO';
                    const overdue = isPedidoAtrasado(p);
                    return (
                      <tr
                        key={p.id}
                        className={`spiro-row-selectable ${selected ? 'spiro-row-selected' : ''}`}
                        onClick={() => setSelectedId((curr) => (curr === p.id ? null : p.id))}
                      >
                        <td className="num">
                          <strong>#{p.numeroPedido}</strong>
                        </td>
                        <td>
                          <span className="spiro-primary-name">{p.clienteDisplay}</span>
                          <span className="spiro-secondary-meta">
                            {p.cantidadProductos} ítem(s)
                          </span>
                        </td>
                        <td className={`num ${overdue ? 'spiro-overdue-text' : ''}`}>
                          {formatDateShort(p.fechaEstimada)}
                        </td>
                        <td className="num spiro-hide-on-split">{formatMoney(p.montoSena)}</td>
                        <td className="num">{formatMoney(p.montoTotal)}</td>
                        <td className="num spiro-hide-on-split">
                          {p.montoTotal === null ? 'A cotizar' : formatMoney(p.saldoPendiente)}
                        </td>
                        <td>
                          <StatusBadge status={p.estado} />
                        </td>
                        <td
                          className="spiro-entregado-cell spiro-hide-on-split"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {p.estado === 'ENTREGADO' ? (
                            <label
                              className="spiro-entregado-check-label spiro-entregado-check-label--done"
                              title="Pedido concluido y entregado"
                            >
                              <input
                                type="checkbox"
                                checked
                                disabled
                                aria-label={`Pedido #${p.numeroPedido} entregado`}
                              />
                              <span>Concluido</span>
                            </label>
                          ) : p.estado === 'CANCELADO' ? (
                            <span className="spiro-muted-dash">—</span>
                          ) : (
                            <label
                              className="spiro-entregado-check-label"
                              title="Marcar como entregado y dar por finalizado"
                            >
                              <input
                                type="checkbox"
                                checked={false}
                                aria-label={`Marcar pedido #${p.numeroPedido} como entregado`}
                                onChange={() =>
                                  void openOrderForAction(p.id, (loaded) =>
                                    setEntregarTarget(loaded),
                                  )
                                }
                              />
                              <span>Entregar</span>
                            </label>
                          )}
                        </td>
                        <td
                          className="actions-col spiro-hide-on-split"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="spiro-row-actions">
                            <button
                              type="button"
                              className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                              onClick={() => setSelectedId(p.id)}
                            >
                              Ver
                            </button>
                            {!closed && (
                              <>
                                <button
                                  type="button"
                                  className="spiro-btn spiro-btn--gold spiro-btn--sm"
                                  onClick={() =>
                                    void openOrderForAction(p.id, (loaded) =>
                                      setCambiarEstadoTarget(loaded),
                                    )
                                  }
                                >
                                  Cambiar estado
                                </button>
                                <button
                                  type="button"
                                  className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                                  onClick={() =>
                                    void openOrderForAction(p.id, (loaded) =>
                                      setFormPageState({
                                        open: true,
                                        mode: 'edit',
                                        initialOrder: loaded,
                                      }),
                                    )
                                  }
                                >
                                  Editar
                                </button>
                              </>
                            )}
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

        <div
          ref={detailSlotRef}
          className="spiro-detail-slot"
          aria-hidden={!isSplit}
        >
          <aside className="spiro-card spiro-detail-panel" aria-label="Detalle del pedido">
            <div className="spiro-card-header">
              <div>
                <h2 className="spiro-card-title">
                  {detail ? `Pedido #${detail.numeroPedido}` : 'Detalle del pedido'}
                </h2>
                <span className="spiro-secondary-meta">
                  {detail
                    ? `${detail.clienteDisplay} · Entrega est.: ${formatDateShort(detail.fechaEstimada)}`
                    : '—'}
                </span>
              </div>

              <div className="spiro-detail-header-actions">
                {detail && detail.estado !== 'CANCELADO' && (
                  <label
                    className={`spiro-entregado-check-label ${detail.estado === 'ENTREGADO' ? 'spiro-entregado-check-label--done' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={detail.estado === 'ENTREGADO'}
                      disabled={detail.estado === 'ENTREGADO'}
                      aria-label={`Entregado pedido #${detail.numeroPedido}`}
                      onChange={() => setEntregarTarget(detail)}
                    />
                    <span>Entregado</span>
                  </label>
                )}

                {detail && !detailClosed && (
                  <>
                    <button
                      type="button"
                      className="spiro-btn spiro-btn--gold spiro-btn--sm"
                      onClick={() => setCambiarEstadoTarget(detail)}
                    >
                      Cambiar estado
                    </button>
                    <button
                      type="button"
                      className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                      onClick={() =>
                        setFormPageState({
                          open: true,
                          mode: 'edit',
                          initialOrder: detail,
                        })
                      }
                    >
                      <EditIcon />
                      Editar
                    </button>
                  </>
                )}

                {detail && (
                  <button
                    type="button"
                    className="spiro-btn spiro-btn--danger spiro-btn--sm"
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(detail);
                    }}
                  >
                    Eliminar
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

            <div className="spiro-card-body">
              {detailLoading ? (
                <p className="spiro-secondary-meta">Cargando detalle...</p>
              ) : detailError ? (
                <div className="spiro-alert" role="alert">
                  {detailError}
                </div>
              ) : detail ? (
                <>
                  <div className="spiro-kpi-grid-4">
                    <div className="spiro-kpi-box">
                      <span className="spiro-kpi-label">Total</span>
                      <span className="spiro-kpi-value">{formatMoney(detail.montoTotal)}</span>
                    </div>
                    <div className="spiro-kpi-box">
                      <span className="spiro-kpi-label">Seña</span>
                      <span className="spiro-kpi-value">{formatMoney(detail.montoSena)}</span>
                    </div>
                    <div className="spiro-kpi-box">
                      <span className="spiro-kpi-label">Pagado</span>
                      <span className="spiro-kpi-value">{formatMoney(detail.montoPagado)}</span>
                    </div>
                    <div className="spiro-kpi-box">
                      <span className="spiro-kpi-label">Saldo</span>
                      <span className="spiro-kpi-value">
                        {detail.montoTotal === null
                          ? 'A cotizar'
                          : formatMoney(detail.saldoPendiente)}
                      </span>
                      <span className="spiro-secondary-meta">
                        {detail.medioPago
                          ? `Medio: ${formatMedioPagoLabel(detail.medioPago)}`
                          : 'Sin pagos'}
                      </span>
                    </div>
                  </div>

                  {(detail.excepcionSena || detail.excepcionPlazo || detail.excepcionEntrega) && (
                    <div className="spiro-alert spiro-alert--warn">
                      <span
                        className="spiro-status-badge spiro-status-badge--warn"
                        style={{ marginRight: '8px' }}
                      >
                        Excepción aplicada
                      </span>
                      {detail.notasExcepcion ?? 'Confirmada manualmente.'}
                    </div>
                  )}

                  {detail.notas && <p className="spiro-detail-notes">{detail.notas}</p>}

                  <h3 className="spiro-section-subtitle">Productos</h3>
                  {detail.productos.map((item) => (
                    <div key={item.id} className="spiro-detail-box">
                      <div className="spiro-detail-item-row">
                        <div>
                          <strong>{item.descripcionProducto}</strong>
                          <span className="spiro-secondary-meta">
                            Cant.: {item.cantidad} · Unit.: {formatMoney(item.precioUnitario)} ·
                            Subtotal: {formatMoney(item.subtotal)}
                          </span>
                        </div>
                        {detailClosed || item.estadoProducto === 'CANCELADO' ? (
                          <StatusBadge status={item.estadoProducto} />
                        ) : (
                          <select
                            className="spiro-select spiro-select--compact"
                            aria-label={`Estado de ${item.descripcionProducto}`}
                            value={item.estadoProducto}
                            onChange={(e) =>
                              void handleProductoEstadoChange(
                                detail.id,
                                item.id,
                                e.target.value as EstadoProducto,
                              )
                            }
                          >
                            <option value="SOLICITADO">Solicitado</option>
                            <option value="PENDIENTE_IMPRESION">Pendiente de impresión</option>
                            <option value="IMPRIMIENDO">Imprimiendo</option>
                            <option value="REALIZADO">Realizado</option>
                            <option value="CANCELADO">Cancelado</option>
                          </select>
                        )}
                      </div>
                    </div>
                  ))}

                  <div className="spiro-section-head-row">
                    <h3 className="spiro-section-subtitle" style={{ margin: 0 }}>
                      Pagos registrados
                    </h3>
                    {detail.estado !== 'CANCELADO' && (
                      <button
                        type="button"
                        className="spiro-btn spiro-btn--wine spiro-btn--sm"
                        onClick={() => setPagoTarget(detail)}
                      >
                        + Registrar pago
                      </button>
                    )}
                  </div>

                  {pagos.length === 0 ? (
                    <p className="spiro-secondary-meta">Sin pagos registrados.</p>
                  ) : (
                    pagos.map((pg) => (
                      <div key={pg.id} className="spiro-detail-box">
                        <div className="spiro-detail-item-row">
                          <div>
                            <strong>
                              {pg.tipo} · {formatMoney(pg.monto)}
                            </strong>
                            <span className="spiro-secondary-meta">
                              {formatMedioPagoLabel(pg.medioPago)} · {formatDateShort(pg.fechaPago)}
                            </span>
                          </div>
                          {detail.estado !== 'CANCELADO' && (
                            <button
                              type="button"
                              className="spiro-btn spiro-btn--danger spiro-btn--sm"
                              onClick={() => void handleVoidPago(detail.id, pg.id)}
                            >
                              Anular
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </>
              ) : null}
            </div>
          </aside>
        </div>
      </div>

      <CambiarEstadoPedidoModal
        open={cambiarEstadoTarget !== null}
        pedido={cambiarEstadoTarget}
        onClose={() => setCambiarEstadoTarget(null)}
        onUpdated={(updated, msg) => {
          setCambiarEstadoTarget(null);
          refreshAll(updated.id);
          showToast(msg);
        }}
      />

      <EntregarPedidoModal
        open={entregarTarget !== null}
        pedido={entregarTarget}
        onClose={() => setEntregarTarget(null)}
        onDelivered={(updated, msg) => {
          setEntregarTarget(null);
          refreshAll(updated.id);
          showToast(msg);
        }}
      />

      <PagoFormModal
        open={pagoTarget !== null}
        pedido={pagoTarget}
        onClose={() => setPagoTarget(null)}
        onSaved={(msg) => {
          const targetId = pagoTarget?.id ?? selectedId;
          setPagoTarget(null);
          refreshAll(targetId ?? undefined);
          showToast(msg);
        }}
      />

      <ConfirmDeleteModal
        open={deleteTarget !== null}
        title={deleteTarget ? `¿Eliminar pedido #${deleteTarget.numeroPedido}?` : 'Eliminar pedido'}
        description="El pedido y sus pagos dejarán de mostrarse en el listado operativo."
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
