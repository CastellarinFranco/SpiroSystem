import { useEffect, useRef, useState } from 'react';
import { ApiError, type PageResponse } from '../../shared/api/client';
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
import { CambiarEstadoPedidoModal, type PedidoTransitionAction } from './CambiarEstadoPedidoModal';
import { EntregarPedidoModal } from './EntregarPedidoModal';
import { ExceptionConfirmModal } from './ExceptionConfirmModal';
import { PagoFormModal } from './PagoFormModal';
import {
  buildPedidoUpdatePayload,
  formatMedioPagoLabel,
  formatTipoPagoLabel,
  isPedidoAtrasado,
  mergeExceptionNotes,
} from './pedidoHelpers';
import { PedidoFormView } from './PedidoFormView';
import {
  actualizarEstadoProducto,
  actualizarPedido,
  anularPago,
  eliminarPedido,
  listarPagos,
  listarPedidosPaginados,
  obtenerContadoresPedidos,
  obtenerPedido,
  obtenerPedidoEliminado,
} from './pedidosApi';
import type {
  EstadoPedido,
  EstadoProducto,
  FiltroRapidoPedido,
  MedioPago,
  PagoPedido,
  PedidoContadores,
  PedidoDetalle,
  PedidoOrden,
  PedidoResumen,
} from './types';
import './PedidosView.css';

const PAGE_SIZE = 10;

const QUICK_FILTER_DEFS: ReadonlyArray<{ key: FiltroRapidoPedido; label: string }> = [
  { key: 'ALL', label: 'Todos' },
  { key: 'EN_CONSULTA', label: 'Solicitados' },
  { key: 'POR_IMPRIMIR', label: 'Por imprimir' },
  { key: 'SALDO_PENDIENTE', label: 'Con saldo pendiente' },
  { key: 'ENTREGAS_SEMANA', label: 'Entregas de la semana' },
  { key: 'ATRASADOS', label: 'Atrasados' },
  { key: 'ELIMINADOS', label: 'Eliminados' },
];

type SaldoFiltro = '' | 'con_saldo' | 'saldado';

function canQuickSettleDelivered(p: {
  estado: EstadoPedido;
  montoTotal: number | null;
  saldoPendiente: number | null;
}): boolean {
  return (
    p.estado === 'ENTREGADO' &&
    p.montoTotal !== null &&
    p.saldoPendiente !== null &&
    p.saldoPendiente > 0
  );
}

export function PedidosView() {
  const [page, setPage] = useState(0);
  const [pageData, setPageData] = useState<PageResponse<PedidoResumen>>({
    content: [],
    page: 0,
    size: PAGE_SIZE,
    totalElements: 0,
    totalPages: 0,
    first: true,
    last: true,
  });
  const [contadores, setContadores] = useState<PedidoContadores>({
    todos: 0,
    enConsulta: 0,
    porImprimir: 0,
    saldoPendiente: 0,
    entregasSemana: 0,
    atrasados: 0,
    eliminados: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Filters
  const [quickFilter, setQuickFilter] = useState<FiltroRapidoPedido>('ALL');
  const [filtroQ, setFiltroQ] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<EstadoPedido | ''>('');
  const [filtroSaldo, setFiltroSaldo] = useState<SaldoFiltro>('');
  const [filtroMedio, setFiltroMedio] = useState<MedioPago | ''>('');
  const [orden, setOrden] = useState<PedidoOrden>('fecha_desc');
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
  const [cambiarEstadoInitialAction, setCambiarEstadoInitialAction] =
    useState<PedidoTransitionAction | null>(null);
  const [entregarTarget, setEntregarTarget] = useState<PedidoDetalle | null>(null);
  const [pagoTarget, setPagoTarget] = useState<PedidoDetalle | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PedidoDetalle | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [pendingProdExc, setPendingProdExc] = useState<{
    pedido: PedidoDetalle;
    productoId: number;
    estadoProducto: EstadoProducto;
    message: string;
    error?: string | null;
  } | null>(null);
  const [prodExcBusy, setProdExcBusy] = useState(false);
  const [voidPagoTarget, setVoidPagoTarget] = useState<{ pedidoId: number; pago: PagoPedido } | null>(null);
  const [voidPagoBusy, setVoidPagoBusy] = useState(false);
  const [voidPagoError, setVoidPagoError] = useState<string | null>(null);

  const detailSlotRef = useRef<HTMLDivElement | null>(null);
  const actionRequestIdRef = useRef(0);
  const [busyProductoIds, setBusyProductoIds] = useState<Record<number, boolean>>({});
  const { toastMessage, showToast } = useToast();

  useEffect(() => {
    return () => {
      actionRequestIdRef.current++;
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
    obtenerContadoresPedidos(controller.signal)
      .then((counts) => {
        if (!controller.signal.aborted) {
          setContadores(counts);
        }
      })
      .catch(() => {
        // Mantiene los contadores actuales sin bloquear el listado de pedidos
      });
    return () => {
      controller.abort();
    };
  }, [reloadNonce]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);

    listarPedidosPaginados(
      {
        page,
        size: PAGE_SIZE,
        ...(quickFilter !== 'ALL' ? { filtro: quickFilter } : {}),
        ...(!isEliminadosView && filtroEstado ? { estado: filtroEstado } : {}),
        ...(debouncedQ.trim() ? { q: debouncedQ.trim() } : {}),
        ...(!isEliminadosView && filtroSaldo ? { saldo: filtroSaldo } : {}),
        ...(!isEliminadosView && filtroMedio ? { medioPago: filtroMedio } : {}),
        ...(!isEliminadosView && orden !== 'fecha_desc' ? { orden } : {}),
      },
      controller.signal,
    )
      .then((paged) => {
        if (controller.signal.aborted) {
          return;
        }
        if (paged.content.length === 0 && page > 0 && paged.totalElements > 0) {
          setPage(Math.max(0, paged.totalPages - 1));
          return;
        }
        setPageData(paged);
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
  }, [page, quickFilter, filtroEstado, debouncedQ, filtroSaldo, filtroMedio, orden, reloadNonce]);

  const isEliminadosView = quickFilter === 'ELIMINADOS';

  useEffect(() => {
    if (selectedId === null) {
      setDetail(null);
      setPagos([]);
      setDetailError(null);
      return;
    }

    const controller = new AbortController();
    if (detail?.id !== selectedId) {
      setDetail(null);
      setPagos([]);
    }
    setDetailLoading(true);
    setDetailError(null);

    if (isEliminadosView) {
      obtenerPedidoEliminado(selectedId, controller.signal)
        .then((pedidoDetail) => {
          if (controller.signal.aborted) {
            return;
          }
          setDetail(pedidoDetail);
          setPagos([]);
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
            return;
          }
          setDetailError(extractHumanErrorMessage(err, 'No se pudo cargar el detalle del pedido eliminado.'));
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setDetailLoading(false);
          }
        });
      return () => {
        controller.abort();
      };
    }

    Promise.all([
      obtenerPedido(selectedId, controller.signal),
      listarPagos(selectedId, controller.signal),
    ])
      .then(([pedidoDetail, pagosList]) => {
        if (controller.signal.aborted) {
          return;
        }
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
  }, [selectedId, detailNonce, isEliminadosView]);

  const visiblePedidos = pageData.content;

  const quickCounts: Record<FiltroRapidoPedido, number> = {
    ALL: contadores.todos,
    EN_CONSULTA: contadores.enConsulta,
    POR_IMPRIMIR: contadores.porImprimir,
    SALDO_PENDIENTE: contadores.saldoPendiente,
    ENTREGAS_SEMANA: contadores.entregasSemana,
    ATRASADOS: contadores.atrasados,
    ELIMINADOS: contadores.eliminados ?? 0,
  };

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

  const openDeletedForRetake = async (id: number) => {
    const reqId = ++actionRequestIdRef.current;
    if (!detailLoading && detail && detail.id === id && isEliminadosView) {
      setFormPageState({ open: true, mode: 'create', initialOrder: detail });
      return;
    }
    try {
      const loaded = await obtenerPedidoEliminado(id);
      if (actionRequestIdRef.current !== reqId) {
        return;
      }
      setFormPageState({ open: true, mode: 'create', initialOrder: loaded });
    } catch (err: unknown) {
      if (actionRequestIdRef.current !== reqId) {
        return;
      }
      showToast(extractHumanErrorMessage(err, 'No se pudo cargar el pedido eliminado.'));
    }
  };

  const openOrderForAction = async (
    id: number,
    onLoaded: (loaded: PedidoDetalle) => void,
  ) => {
    const reqId = ++actionRequestIdRef.current;
    if (!detailLoading && detail && detail.id === id) {
      onLoaded(detail);
      return;
    }
    try {
      const loaded = await obtenerPedido(id);
      if (actionRequestIdRef.current !== reqId) {
        return;
      }
      onLoaded(loaded);
    } catch (err: unknown) {
      if (actionRequestIdRef.current !== reqId) {
        return;
      }
      showToast(extractHumanErrorMessage(err, 'No se pudo cargar el pedido.'));
    }
  };

  const handleProductoEstadoChange = async (
    pedidoId: number,
    productoId: number,
    estadoProducto: EstadoProducto,
  ) => {
    if (busyProductoIds[productoId]) {
      return;
    }
    setBusyProductoIds((prev) => ({ ...prev, [productoId]: true }));
    try {
      const updated = await actualizarEstadoProducto(pedidoId, productoId, estadoProducto);
      setDetail((curr) => (curr?.id === updated.id ? updated : curr));
      setReloadNonce((n) => n + 1);
      showToast('Estado del producto actualizado.');
    } catch (err: unknown) {
      if (
        err instanceof ApiError &&
        err.confirmationField === 'excepcionSena' &&
        detail &&
        detail.id === pedidoId
      ) {
        setPendingProdExc({
          pedido: detail,
          productoId,
          estadoProducto,
          message: extractHumanErrorMessage(
            err,
            'La seña es menor al 50% sugerido; confirmá la excepción para actualizar el producto.',
          ),
        });
        return;
      }
      showToast(extractHumanErrorMessage(err, 'No se pudo actualizar el producto.'));
    } finally {
      setBusyProductoIds((prev) => {
        const next = { ...prev };
        delete next[productoId];
        return next;
      });
    }
  };

  const handleConfirmProdExc = async (notas: string | null) => {
    if (!pendingProdExc || prodExcBusy) {
      return;
    }
    const { pedido, productoId, estadoProducto } = pendingProdExc;
    setProdExcBusy(true);
    setPendingProdExc((curr) => (curr ? { ...curr, error: null } : null));
    let updatedPedido = pedido;
    try {
      if (!pedido.excepcionSena) {
        const payload = buildPedidoUpdatePayload(pedido, {
          excepcionSena: true,
          notasExcepcion: mergeExceptionNotes(pedido.notasExcepcion, notas),
        });
        updatedPedido = await actualizarPedido(pedido.id, payload);
        setDetail((curr) => (curr?.id === updatedPedido.id ? updatedPedido : curr));
        setPendingProdExc((curr) => (curr ? { ...curr, pedido: updatedPedido } : null));
      }
      const updated = await actualizarEstadoProducto(pedido.id, productoId, estadoProducto);
      setPendingProdExc(null);
      setDetail((curr) => (curr?.id === updated.id ? updated : curr));
      setReloadNonce((n) => n + 1);
      showToast('Estado del producto actualizado.');
    } catch (err: unknown) {
      const msg = extractHumanErrorMessage(err, 'No se pudo confirmar la excepción del producto.');
      if (updatedPedido !== pedido) {
        setPendingProdExc((curr) =>
          curr
            ? {
                ...curr,
                pedido: updatedPedido,
                message: `La excepción quedó guardada, pero falló el cambio del producto: ${msg}`,
                error: null,
              }
            : null,
        );
      } else {
        setPendingProdExc((curr) => (curr ? { ...curr, error: msg } : null));
      }
    } finally {
      setProdExcBusy(false);
    }
  };

  const handleConfirmVoidPago = async () => {
    if (!voidPagoTarget) {
      return;
    }
    setVoidPagoBusy(true);
    setVoidPagoError(null);
    try {
      await anularPago(voidPagoTarget.pedidoId, voidPagoTarget.pago.id);
      const targetPedidoId = voidPagoTarget.pedidoId;
      setVoidPagoTarget(null);
      refreshAll(targetPedidoId);
      showToast('Pago anulado y saldo recalculado.');
    } catch (err: unknown) {
      setVoidPagoError(extractHumanErrorMessage(err, 'No se pudo anular el pago.'));
    } finally {
      setVoidPagoBusy(false);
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
  }, [isSplit, formPageState.open]);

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
            if (!wasEdit && quickFilter === 'ELIMINADOS') {
              setQuickFilter('ALL');
              setPage(0);
            }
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
          onClick={() => {
            actionRequestIdRef.current++;
            setFormPageState({ open: true, mode: 'create', initialOrder: null });
          }}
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
              aria-pressed={active}
              className={`spiro-quick-pill ${active ? 'spiro-quick-pill--active' : ''}`}
              onClick={() => {
                setPage(0);
                if ((pill.key === 'ELIMINADOS') !== (quickFilter === 'ELIMINADOS')) {
                  setSelectedId(null);
                }
                setQuickFilter(pill.key);
                setFiltroEstado('');
                if (pill.key === 'SALDO_PENDIENTE') {
                  setFiltroSaldo('');
                }
              }}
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
        aria-expanded={filtersOpenMobile}
        aria-controls="pedidos-filters-panel"
        onClick={() => setFiltersOpenMobile((prev) => !prev)}
      >
        <FilterIcon />
        Filtros
        {activeFiltersCount > 0 && (
          <span className="spiro-filters-badge">{activeFiltersCount}</span>
        )}
      </button>

      <section
        id="pedidos-filters-panel"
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
                  placeholder={isEliminadosView ? 'Cliente o producto...' : 'N°, cliente o producto...'}
                  value={filtroQ}
                  onChange={(e) => {
                    setPage(0);
                    setFiltroQ(e.target.value);
                  }}
                />
              </div>
            </div>

            {!isEliminadosView && (
              <>
                <div className="spiro-field">
                  <label htmlFor="f-p-estado">Estado</label>
                  <select
                    id="f-p-estado"
                    className="spiro-select"
                    value={filtroEstado}
                    onChange={(e) => {
                      setPage(0);
                      setFiltroEstado(e.target.value as EstadoPedido | '');
                      if (quickFilter !== 'ALL') {
                        setQuickFilter('ALL');
                      }
                    }}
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
                    onChange={(e) => {
                      setPage(0);
                      setFiltroSaldo(e.target.value as SaldoFiltro);
                      if (quickFilter === 'SALDO_PENDIENTE') {
                        setQuickFilter('ALL');
                      }
                    }}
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
                    onChange={(e) => {
                      setPage(0);
                      setFiltroMedio(e.target.value as MedioPago | '');
                    }}
                  >
                    <option value="">Todos</option>
                    <option value="EFECTIVO">Efectivo</option>
                    <option value="TRANSFERENCIA">Transferencia</option>
                    <option value="MIXTO">Mixto</option>
                  </select>
                </div>
              </>
            )}
          </div>

          <div className="spiro-filters-footer">
            <div className="spiro-filters-footer-left">
              {!isEliminadosView && (
                <div className="spiro-inline-sort">
                  <label htmlFor="f-p-orden">Ordenar por</label>
                  <select
                    id="f-p-orden"
                    className="spiro-select spiro-select--compact"
                    value={orden}
                    onChange={(e) => {
                      setPage(0);
                      setOrden(e.target.value as PedidoOrden);
                    }}
                  >
                    <option value="fecha_desc">Fecha (más recientes)</option>
                    <option value="fecha_asc">Fecha (más antiguos)</option>
                    <option value="entrega_asc">Entrega más próxima</option>
                    <option value="monto_desc">Monto (mayor a menor)</option>
                    <option value="monto_asc">Monto (menor a mayor)</option>
                    <option value="estado">Estado (agrupado)</option>
                  </select>
                </div>
              )}
              <span className="spiro-results-count">
                Mostrando {visiblePedidos.length} de {pageData.totalElements}{' '}
                {isEliminadosView ? 'pedidos eliminados' : 'pedidos'}
              </span>
            </div>
            <button
              type="button"
              className="spiro-btn spiro-btn--ghost spiro-btn--sm"
              onClick={() => {
                setPage(0);
                setQuickFilter('ALL');
                setFiltroQ('');
                setFiltroEstado('');
                setFiltroSaldo('');
                setFiltroMedio('');
                setOrden('fecha_desc');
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
            <TableSkeleton rows={6} columns={5} label="Cargando pedidos..." />
          ) : loadError ? (
            <div className="spiro-pedidos-state-msg" role="alert">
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
              <strong>
                {isEliminadosView ? 'No hay pedidos eliminados' : 'No hay pedidos para mostrar'}
              </strong>
              <span>
                {isEliminadosView
                  ? 'Cuando elimines un pedido quedará guardado aquí sin número para poder retomarlo.'
                  : 'Probá cambiando los filtros o cargá un pedido nuevo.'}
              </span>
            </div>
          ) : (
            <div className="spiro-table-wrap">
              <table className="spiro-table">
                <thead>
                  <tr>
                    <th className="num">N°</th>
                    <th>Cliente / Ítems</th>
                    <th className="num">Entrega est.</th>
                    <th className="num spiro-hide-on-split">Seña</th>
                    <th className="num">Total</th>
                    <th className="num spiro-hide-on-split">Saldo adeudado</th>
                    <th>Estado</th>
                    {!isEliminadosView && (
                      <th className="spiro-entregado-cell spiro-hide-on-split">Entregado</th>
                    )}
                    <th className="actions-col spiro-hide-on-split">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePedidos.map((p) => {
                    const selected = p.id === selectedId;
                    const closed = p.estado === 'ENTREGADO' || p.estado === 'CANCELADO';
                    const overdue = !isEliminadosView && isPedidoAtrasado(p);
                    return (
                      <tr
                        key={p.id}
                        className={`spiro-row-selectable ${selected ? 'spiro-row-selected' : ''}`}
                        tabIndex={0}
                        onClick={() => setSelectedId((curr) => (curr === p.id ? null : p.id))}
                        onKeyDown={(e) => {
                          if (e.target !== e.currentTarget) {
                            return;
                          }
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedId((curr) => (curr === p.id ? null : p.id));
                          }
                        }}
                      >
                        <td className="num">
                          {p.numeroPedido === null ? (
                            <span className="spiro-muted-dash" title="Sin número asignado">
                              —
                            </span>
                          ) : (
                            <strong>#{p.numeroPedido}</strong>
                          )}
                        </td>
                        <td>
                          <span className="spiro-primary-name">{p.clienteDisplay}</span>
                          <span className="spiro-secondary-meta">
                            {p.cantidadProductos} {p.cantidadProductos === 1 ? 'ítem' : 'ítems'}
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
                          {isEliminadosView ? (
                            <span className="spiro-status-badge spiro-status-badge--danger">
                              Eliminado
                            </span>
                          ) : (
                            <StatusBadge status={p.estado} />
                          )}
                        </td>
                        {!isEliminadosView && (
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
                            ) : p.estado === 'CANCELADO' || p.estado === 'SOLICITADO' ? (
                              <span
                                className="spiro-muted-dash"
                                title={
                                  p.estado === 'SOLICITADO'
                                    ? 'Pasá el pedido a producción para habilitar la entrega'
                                    : undefined
                                }
                              >
                                —
                              </span>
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
                        )}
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
                            {isEliminadosView ? (
                              <button
                                type="button"
                                className="spiro-btn spiro-btn--wine spiro-btn--sm"
                                onClick={() => void openDeletedForRetake(p.id)}
                              >
                                Retomar pedido
                              </button>
                            ) : (
                              <>
                                {canQuickSettleDelivered(p) && (
                                  <button
                                    type="button"
                                    className="spiro-btn spiro-btn--gold spiro-btn--sm"
                                    onClick={() =>
                                      void openOrderForAction(p.id, (loaded) => {
                                        setCambiarEstadoInitialAction('abono-total');
                                        setCambiarEstadoTarget(loaded);
                                      })
                                    }
                                  >
                                    Abonó total
                                  </button>
                                )}
                                {!closed && (
                                  <>
                                    <button
                                      type="button"
                                      className="spiro-btn spiro-btn--gold spiro-btn--sm"
                                      onClick={() =>
                                        void openOrderForAction(p.id, (loaded) => {
                                          setCambiarEstadoInitialAction(null);
                                          setCambiarEstadoTarget(loaded);
                                        })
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
          {!loading && !loadError && (
            <PaginationBar
              page={page}
              size={PAGE_SIZE}
              totalElements={pageData.totalElements}
              totalPages={pageData.totalPages}
              loading={loading}
              itemLabel="pedidos"
              onPageChange={setPage}
            />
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
                  {detail
                    ? isEliminadosView || detail.numeroPedido === null
                      ? 'Pedido eliminado'
                      : `Pedido #${detail.numeroPedido}`
                    : 'Detalle del pedido'}
                </h2>
                <span className="spiro-secondary-meta">
                  {detail
                    ? isEliminadosView
                      ? `${detail.clienteDisplay} · Sin número asignado`
                      : `${detail.clienteDisplay} · Entrega est.: ${formatDateShort(detail.fechaEstimada)}`
                    : '—'}
                </span>
              </div>

              <div className="spiro-detail-header-actions">
                {detail && !detailLoading && !detailError && isEliminadosView && (
                  <button
                    type="button"
                    className="spiro-btn spiro-btn--wine spiro-btn--sm"
                    onClick={() =>
                      setFormPageState({
                        open: true,
                        mode: 'create',
                        initialOrder: detail,
                      })
                    }
                  >
                    Retomar como pedido
                  </button>
                )}

                {detail && !detailLoading && !detailError && !isEliminadosView && detail.estado !== 'CANCELADO' && detail.estado !== 'SOLICITADO' && (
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

                {detail && !detailLoading && !detailError && !isEliminadosView && canQuickSettleDelivered(detail) && (
                  <button
                    type="button"
                    className="spiro-btn spiro-btn--gold spiro-btn--sm"
                    onClick={() => {
                      setCambiarEstadoInitialAction('abono-total');
                      setCambiarEstadoTarget(detail);
                    }}
                  >
                    Abonó total
                  </button>
                )}

                {detail && !detailLoading && !detailError && !isEliminadosView && !detailClosed && (
                  <>
                    <button
                      type="button"
                      className="spiro-btn spiro-btn--gold spiro-btn--sm"
                      onClick={() => {
                        setCambiarEstadoInitialAction(null);
                        setCambiarEstadoTarget(detail);
                      }}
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

                {detail && !detailLoading && !detailError && !isEliminadosView && (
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
                <DetailSkeleton kpiCount={4} rows={3} label="Cargando detalle del pedido..." />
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
                      <span className="spiro-kpi-label">Saldo adeudado</span>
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
                          {item.modeloNombre && (
                            <span className="spiro-secondary-meta">Modelo: {item.modeloNombre}</span>
                          )}
                          <span className="spiro-secondary-meta">
                            Cant.: {item.cantidad} · Unit.: {formatMoney(item.precioUnitario)} ·
                            Subtotal: {formatMoney(item.subtotal)}
                          </span>
                        </div>
                        {isEliminadosView || detailClosed || item.estadoProducto === 'CANCELADO' ? (
                          <StatusBadge status={item.estadoProducto} />
                        ) : (
                          <select
                            className="spiro-select spiro-select--compact"
                            aria-label={`Estado de ${item.descripcionProducto}`}
                            value={item.estadoProducto}
                            disabled={Boolean(busyProductoIds[item.id])}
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
                    {!isEliminadosView && detail.estado !== 'CANCELADO' && (
                      <button
                        type="button"
                        className="spiro-btn spiro-btn--wine spiro-btn--sm"
                        disabled={detail.saldoPendiente !== null && detail.saldoPendiente <= 0}
                        title={
                          detail.saldoPendiente !== null && detail.saldoPendiente <= 0
                            ? 'El pedido ya está saldado'
                            : undefined
                        }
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
                              {formatTipoPagoLabel(pg.tipo)} · {formatMoney(pg.monto)}
                            </strong>
                            <span className="spiro-secondary-meta">
                              {formatMedioPagoLabel(pg.medioPago)} · {formatDateShort(pg.fechaPago)}
                              {pg.observacion ? ` · ${pg.observacion}` : ''}
                            </span>
                          </div>
                          {detail.estado !== 'CANCELADO' && (
                            <button
                              type="button"
                              className="spiro-btn spiro-btn--danger spiro-btn--sm"
                              onClick={() => {
                                setVoidPagoError(null);
                                setVoidPagoTarget({ pedidoId: detail.id, pago: pg });
                              }}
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
        initialAction={cambiarEstadoInitialAction}
        onClose={() => {
          setCambiarEstadoTarget(null);
          setCambiarEstadoInitialAction(null);
        }}
        onUpdated={(updated, msg) => {
          setCambiarEstadoTarget(null);
          setCambiarEstadoInitialAction(null);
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

      <ExceptionConfirmModal
        open={pendingProdExc !== null}
        message={pendingProdExc?.message ?? ''}
        error={pendingProdExc?.error ?? null}
        busy={prodExcBusy}
        onCancel={() => setPendingProdExc(null)}
        onConfirm={(notas) => void handleConfirmProdExc(notas)}
      />

      <ConfirmDeleteModal
        open={voidPagoTarget !== null}
        title="¿Anular pago?"
        description={
          voidPagoTarget
            ? `Se anulará el registro de ${formatTipoPagoLabel(voidPagoTarget.pago.tipo)} por ${formatMoney(voidPagoTarget.pago.monto)} y se recalculará el saldo del pedido.`
            : 'Se anulará el pago seleccionado.'
        }
        error={voidPagoError}
        busy={voidPagoBusy}
        confirmLabel="Anular pago"
        busyLabel="Anulando..."
        onCancel={() => {
          setVoidPagoTarget(null);
          setVoidPagoError(null);
        }}
        onConfirm={() => void handleConfirmVoidPago()}
      />

      {toastMessage && (
        <div className="spiro-toast" role="status" aria-live="polite">
          {toastMessage}
        </div>
      )}
    </section>
  );
}
