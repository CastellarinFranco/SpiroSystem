import { useEffect, useMemo, useState } from 'react';
import { DetailSkeleton } from '../../shared/components/Skeleton';
import { StatusBadge } from '../../shared/components/StatusBadge';
import {
  extractHumanErrorMessage,
  formatDateShort,
  formatMoney,
} from '../../shared/utils/formatters';
import { ClienteDetalleModal } from '../clientes/ClienteDetalleModal';
import { addDaysIso, todayIso } from '../pedidos/pedidoHelpers';
import {
  obtenerClientesFrecuentes,
  obtenerModelosMasVendidos,
  obtenerPendientesImpresion,
  obtenerSaldosPendientes,
} from './reportesApi';
import type {
  ClienteFrecuente,
  ModeloMasVendido,
  PendienteImpresionItem,
  ReporteTabId,
  SaldoPendientePedido,
} from './types';
import './ReportesView.css';

type DatePresetId = '30d' | '90d' | 'year' | 'all' | 'custom';

function presetDates(preset: Exclude<DatePresetId, 'custom'>): { desde: string; hasta: string } {
  const today = todayIso();
  switch (preset) {
    case '30d':
      return { desde: addDaysIso(today, -30), hasta: today };
    case '90d':
      return { desde: addDaysIso(today, -90), hasta: today };
    case 'year':
      return { desde: `${today.slice(0, 4)}-01-01`, hasta: today };
    case 'all':
    default:
      return { desde: '', hasta: '' };
  }
}

function formatClienteContacto(c: ClienteFrecuente): string {
  const parts: string[] = [];
  if (c.whatsapp) {
    parts.push(`WhatsApp: ${c.whatsapp}`);
  }
  if (c.instagram) {
    parts.push(`Instagram: ${c.instagram}`);
  }
  return parts.join(' · ') || 'Sin contacto cargado';
}

export function ReportesView() {
  const initialDates = presetDates('year');

  const [activeTab, setActiveTab] = useState<ReporteTabId>('clientes');
  const [activePreset, setActivePreset] = useState<DatePresetId>('year');
  const [fechaDesde, setFechaDesde] = useState(initialDates.desde);
  const [fechaHasta, setFechaHasta] = useState(initialDates.hasta);

  const [clientes, setClientes] = useState<ClienteFrecuente[]>([]);
  const [modelos, setModelos] = useState<ModeloMasVendido[]>([]);
  const [pendientes, setPendientes] = useState<PendienteImpresionItem[]>([]);
  const [saldos, setSaldos] = useState<SaldoPendientePedido[]>([]);

  const [opsLoading, setOpsLoading] = useState(true);
  const [commercialLoading, setCommercialLoading] = useState(true);
  const [opsError, setOpsError] = useState<string | null>(null);
  const [commercialError, setCommercialError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [selectedCliente, setSelectedCliente] = useState<ClienteFrecuente | null>(null);

  const dateValidationError = useMemo(() => {
    if (fechaDesde && fechaHasta && fechaDesde > fechaHasta) {
      return 'La fecha "Desde" no puede ser posterior a la fecha "Hasta".';
    }
    return null;
  }, [fechaDesde, fechaHasta]);

  // Initial + manual refresh of operational lists
  useEffect(() => {
    const controller = new AbortController();
    setOpsLoading(true);
    setOpsError(null);

    Promise.all([
      obtenerPendientesImpresion(controller.signal),
      obtenerSaldosPendientes(controller.signal),
    ])
      .then(([pendientesData, saldosData]) => {
        setPendientes(pendientesData);
        setSaldos(saldosData);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setOpsError(extractHumanErrorMessage(err, 'No se pudieron cargar los reportes operativos.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setOpsLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [reloadNonce]);

  // Commercial rankings depend on date range (blocked if Desde > Hasta)
  useEffect(() => {
    if (dateValidationError) {
      setCommercialLoading(false);
      return;
    }
    const controller = new AbortController();
    setCommercialLoading(true);
    setCommercialError(null);
    const filters = {
      ...(fechaDesde ? { fechaDesde } : {}),
      ...(fechaHasta ? { fechaHasta } : {}),
    };

    Promise.all([
      obtenerClientesFrecuentes(filters, controller.signal),
      obtenerModelosMasVendidos(filters, controller.signal),
    ])
      .then(([clientesData, modelosData]) => {
        setClientes(clientesData);
        setModelos(modelosData);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          return;
        }
        setCommercialError(extractHumanErrorMessage(err, 'No se pudieron cargar los reportes comerciales.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setCommercialLoading(false);
        }
      });

    return () => {
      controller.abort();
    };
  }, [fechaDesde, fechaHasta, dateValidationError, reloadNonce]);

  const totalFacturacion = useMemo(
    () => clientes.reduce((acc, c) => acc + Number(c.montoTotalFacturado || 0), 0),
    [clientes],
  );
  const totalSaldos = useMemo(
    () => saldos.reduce((acc, s) => acc + Number(s.saldoPendiente ?? 0), 0),
    [saldos],
  );
  const atrasadosCount = useMemo(
    () => pendientes.filter((item) => item.atrasado).length,
    [pendientes],
  );

  const clientesMasPagaron = useMemo(
    () =>
      [...clientes]
        .filter((c) => Number(c.montoTotalPagado || 0) > 0)
        .sort((a, b) => {
          const pagadoDiff = Number(b.montoTotalPagado || 0) - Number(a.montoTotalPagado || 0);
          if (pagadoDiff !== 0) return pagadoDiff;
          const facturadoDiff =
            Number(b.montoTotalFacturado || 0) - Number(a.montoTotalFacturado || 0);
          if (facturadoDiff !== 0) return facturadoDiff;
          const pedidosDiff = b.cantidadPedidos - a.cantidadPedidos;
          if (pedidosDiff !== 0) return pedidosDiff;
          return a.clienteDisplay.localeCompare(b.clienteDisplay, 'es', { sensitivity: 'base' });
        }),
    [clientes],
  );

  const maxFacturado = useMemo(
    () => Math.max(1, ...clientes.map((c) => Number(c.montoTotalFacturado || 0))),
    [clientes],
  );
  const maxPagado = useMemo(
    () => Math.max(1, ...clientesMasPagaron.map((c) => Number(c.montoTotalPagado || 0))),
    [clientesMasPagaron],
  );
  const maxUnidades = useMemo(
    () => Math.max(1, ...modelos.map((m) => Number(m.unidadesVendidas || 0))),
    [modelos],
  );

  const applyPreset = (preset: Exclude<DatePresetId, 'custom'>) => {
    const range = presetDates(preset);
    setActivePreset(preset);
    setFechaDesde(range.desde);
    setFechaHasta(range.hasta);
  };

  const isCommercialTab = activeTab === 'clientes' || activeTab === 'pagos' || activeTab === 'modelos';
  const activeError = isCommercialTab ? commercialError : opsError;
  const activeLoading = isCommercialTab ? commercialLoading : opsLoading;

  return (
    <section aria-label="Reportes">
      <div className="spiro-view-header">
        <div>
          <h1 className="spiro-view-title">Reportes</h1>
          <p className="spiro-reportes-subtitle">
            Resumen comercial por período y seguimiento operativo de impresión y cobranzas.
          </p>
        </div>
        <button
          type="button"
          className="spiro-btn spiro-btn--neutral"
          onClick={() => setReloadNonce((n) => n + 1)}
        >
          Actualizar datos
        </button>
      </div>

      <section className="spiro-reportes-kpi-grid" aria-label="Indicadores clave">
        <article className="spiro-reportes-kpi-card">
          <span className="spiro-reportes-kpi-label">Facturación del período</span>
          <span className="spiro-reportes-kpi-value" data-testid="kpi-facturacion">
            {commercialLoading || dateValidationError || commercialError
              ? '—'
              : formatMoney(totalFacturacion)}
          </span>
          <span className="spiro-reportes-kpi-meta">Sobre pedidos activos del período</span>
        </article>

        <article className="spiro-reportes-kpi-card spiro-reportes-kpi-card--gold">
          <span className="spiro-reportes-kpi-label">Saldos por cobrar</span>
          <span className="spiro-reportes-kpi-value" data-testid="kpi-saldos">
            {opsLoading || opsError ? '—' : formatMoney(totalSaldos)}
          </span>
          <span className="spiro-reportes-kpi-meta">
            {opsLoading
              ? 'Cargando...'
              : opsError
                ? 'Error al cargar'
                : `${saldos.length} pedido(s) con saldo o a cotizar`}
          </span>
        </article>

        <article className="spiro-reportes-kpi-card spiro-reportes-kpi-card--info">
          <span className="spiro-reportes-kpi-label">Ítems por imprimir</span>
          <span className="spiro-reportes-kpi-value" data-testid="kpi-pendientes">
            {opsLoading || opsError ? '—' : pendientes.length}
          </span>
          <span className="spiro-reportes-kpi-meta">Ordenados por fecha estimada</span>
        </article>

        <article className="spiro-reportes-kpi-card spiro-reportes-kpi-card--danger">
          <span className="spiro-reportes-kpi-label">Ítems atrasados</span>
          <span className="spiro-reportes-kpi-value" data-testid="kpi-atrasados">
            {opsLoading || opsError ? '—' : atrasadosCount}
          </span>
          <span className="spiro-reportes-kpi-meta">Con entrega vencida hoy</span>
        </article>
      </section>

      <div className="spiro-report-tabs" role="tablist" aria-label="Vistas de reportes">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'clientes'}
          className={`spiro-report-pill ${activeTab === 'clientes' ? 'spiro-report-pill--active' : ''}`}
          onClick={() => setActiveTab('clientes')}
        >
          <span>Clientes frecuentes</span>
          <span className="spiro-report-pill-count">{clientes.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'pagos'}
          className={`spiro-report-pill ${activeTab === 'pagos' ? 'spiro-report-pill--active' : ''}`}
          onClick={() => setActiveTab('pagos')}
        >
          <span>Clientes que más pagaron</span>
          <span className="spiro-report-pill-count">{clientesMasPagaron.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'modelos'}
          className={`spiro-report-pill ${activeTab === 'modelos' ? 'spiro-report-pill--active' : ''}`}
          onClick={() => setActiveTab('modelos')}
        >
          <span>Modelos más vendidos</span>
          <span className="spiro-report-pill-count">{modelos.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'pendientes'}
          className={`spiro-report-pill ${activeTab === 'pendientes' ? 'spiro-report-pill--active' : ''}`}
          onClick={() => setActiveTab('pendientes')}
        >
          <span>Pendientes de impresión</span>
          <span className="spiro-report-pill-count">{pendientes.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'saldos'}
          className={`spiro-report-pill ${activeTab === 'saldos' ? 'spiro-report-pill--active' : ''}`}
          onClick={() => setActiveTab('saldos')}
        >
          <span>Saldos pendientes</span>
          <span className="spiro-report-pill-count">{saldos.length}</span>
        </button>
      </div>

      {isCommercialTab && (
        <section className="spiro-card spiro-filters-card" aria-label="Filtro por período">
          <div className="spiro-filters-body">
            <div className="spiro-reportes-filters-row">
              <div className="spiro-reportes-date-inputs">
                <div className="spiro-field">
                  <label htmlFor="r-desde">Desde</label>
                  <input
                    id="r-desde"
                    className="spiro-input"
                    type="date"
                    value={fechaDesde}
                    onChange={(e) => {
                      setActivePreset('custom');
                      setFechaDesde(e.target.value);
                    }}
                  />
                </div>
                <div className="spiro-field">
                  <label htmlFor="r-hasta">Hasta</label>
                  <input
                    id="r-hasta"
                    className="spiro-input"
                    type="date"
                    value={fechaHasta}
                    onChange={(e) => {
                      setActivePreset('custom');
                      setFechaHasta(e.target.value);
                    }}
                  />
                </div>
              </div>

              <div className="spiro-reportes-presets">
                {(
                  [
                    ['30d', 'Últimos 30 días'],
                    ['90d', 'Últimos 90 días'],
                    ['year', 'Este año'],
                    ['all', 'Todo el histórico'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`spiro-btn spiro-btn--neutral spiro-btn--sm ${activePreset === key ? 'spiro-btn--preset-active' : ''}`}
                    onClick={() => applyPreset(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {dateValidationError && (
              <div className="spiro-alert" role="alert" style={{ marginTop: 'var(--space-3)', marginBottom: 0 }}>
                {dateValidationError}
              </div>
            )}
          </div>
        </section>
      )}

      {isCommercialTab && dateValidationError ? (
        <section className="spiro-card">
          <div className="spiro-reportes-state-msg">
            <p>Corregí el rango de fechas para visualizar los reportes comerciales.</p>
          </div>
        </section>
      ) : activeError ? (
        <section className="spiro-card">
          <div className="spiro-reportes-state-msg" role="alert">
            <p>{activeError}</p>
            <button
              type="button"
              className="spiro-btn spiro-btn--neutral spiro-btn--sm"
              onClick={() => setReloadNonce((n) => n + 1)}
            >
              Reintentar
            </button>
          </div>
        </section>
      ) : activeLoading ? (
        <section className="spiro-card" style={{ padding: 'var(--space-5)' }}>
          <DetailSkeleton kpiCount={4} rows={4} label="Cargando reportes..." />
        </section>
      ) : (
        <>
          {activeTab === 'clientes' && (
            <section className="spiro-card" aria-label="Clientes frecuentes">
              <div className="spiro-card-header">
                <div>
                  <h2 className="spiro-card-title">Clientes frecuentes</h2>
                  <span className="spiro-secondary-meta">
                    Ordenados por cantidad de pedidos y facturación total del período seleccionado.
                  </span>
                </div>
              </div>

              {clientes.length === 0 ? (
                <div className="spiro-empty-state">
                  <strong>Sin clientes registrados en este período</strong>
                  <span>Probá ampliando las fechas o eligiendo Todo el histórico.</span>
                </div>
              ) : (
                <div className="spiro-table-wrap">
                  <table className="spiro-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Cliente</th>
                        <th className="num">Pedidos</th>
                        <th className="num">Facturado</th>
                        <th className="num">Pagado</th>
                        <th>Participación</th>
                        <th className="num">Último pedido</th>
                      </tr>
                    </thead>
                    <tbody>
                      {clientes.map((c, idx) => {
                        const pct = Math.round((Number(c.montoTotalFacturado || 0) / maxFacturado) * 100);
                        return (
                          <tr
                            key={c.clienteId}
                            className="spiro-row-selectable"
                            tabIndex={0}
                            onClick={() => setSelectedCliente(c)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedCliente(c);
                              }
                            }}
                          >
                            <td>
                              <span className={`spiro-rank-num ${idx === 0 ? 'spiro-rank-num--top' : ''}`}>
                                {idx + 1}
                              </span>
                            </td>
                            <td>
                              <span className="spiro-primary-name">{c.clienteDisplay}</span>
                              <span className="spiro-secondary-meta">{formatClienteContacto(c)}</span>
                            </td>
                            <td className="num">
                              <strong>{c.cantidadPedidos}</strong>
                            </td>
                            <td className="num">
                              <strong>{formatMoney(c.montoTotalFacturado)}</strong>
                            </td>
                            <td className="num">{formatMoney(c.montoTotalPagado)}</td>
                            <td>
                              <div className="spiro-bar-track">
                                <div className="spiro-bar-fill" style={{ width: `${pct}%` }} />
                              </div>
                            </td>
                            <td className="num">{formatDateShort(c.ultimoPedido)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeTab === 'pagos' && (
            <section className="spiro-card" aria-label="Clientes que más pagaron">
              <div className="spiro-card-header">
                <div>
                  <h2 className="spiro-card-title">Clientes que más pagaron</h2>
                  <span className="spiro-secondary-meta">
                    Ordenados por monto total abonado en pedidos activos del período seleccionado.
                  </span>
                </div>
              </div>

              {clientesMasPagaron.length === 0 ? (
                <div className="spiro-empty-state">
                  <strong>Sin pagos registrados en este período</strong>
                  <span>Probá ampliando las fechas o eligiendo Todo el histórico.</span>
                </div>
              ) : (
                <div className="spiro-table-wrap">
                  <table className="spiro-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Cliente</th>
                        <th className="num">Pagado</th>
                        <th className="num">Facturado</th>
                        <th className="num">Pedidos</th>
                        <th>Participación</th>
                        <th className="num">Último pedido</th>
                      </tr>
                    </thead>
                    <tbody>
                      {clientesMasPagaron.map((c, idx) => {
                        const pct = Math.round((Number(c.montoTotalPagado || 0) / maxPagado) * 100);
                        return (
                          <tr
                            key={c.clienteId}
                            className="spiro-row-selectable"
                            tabIndex={0}
                            onClick={() => setSelectedCliente(c)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setSelectedCliente(c);
                              }
                            }}
                          >
                            <td>
                              <span className={`spiro-rank-num ${idx === 0 ? 'spiro-rank-num--top' : ''}`}>
                                {idx + 1}
                              </span>
                            </td>
                            <td>
                              <span className="spiro-primary-name">{c.clienteDisplay}</span>
                              <span className="spiro-secondary-meta">{formatClienteContacto(c)}</span>
                            </td>
                            <td className="num">
                              <strong>{formatMoney(c.montoTotalPagado)}</strong>
                            </td>
                            <td className="num">{formatMoney(c.montoTotalFacturado)}</td>
                            <td className="num">{c.cantidadPedidos}</td>
                            <td>
                              <div className="spiro-bar-track">
                                <div className="spiro-bar-fill" style={{ width: `${pct}%` }} />
                              </div>
                            </td>
                            <td className="num">{formatDateShort(c.ultimoPedido)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeTab === 'modelos' && (
            <section className="spiro-card" aria-label="Modelos más vendidos">
              <div className="spiro-card-header">
                <div>
                  <h2 className="spiro-card-title">Modelos más vendidos</h2>
                  <span className="spiro-secondary-meta">
                    Ranking por unidades vendidas e ingresos generados en pedidos activos.
                  </span>
                </div>
              </div>

              {modelos.length === 0 ? (
                <div className="spiro-empty-state">
                  <strong>Sin modelos vendidos en este período</strong>
                  <span>Los productos vinculados a modelos de biblioteca aparecerán aquí.</span>
                </div>
              ) : (
                <div className="spiro-table-wrap">
                  <table className="spiro-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Modelo</th>
                        <th>Categoría</th>
                        <th className="num">Unidades</th>
                        <th className="num">Pedidos</th>
                        <th className="num">Ingresos</th>
                        <th>Volumen</th>
                      </tr>
                    </thead>
                    <tbody>
                      {modelos.map((m, idx) => {
                        const pct = Math.round((Number(m.unidadesVendidas || 0) / maxUnidades) * 100);
                        return (
                          <tr key={m.modeloId}>
                            <td>
                              <span className={`spiro-rank-num ${idx === 0 ? 'spiro-rank-num--top' : ''}`}>
                                {idx + 1}
                              </span>
                            </td>
                            <td>
                              <span className="spiro-primary-name">{m.nombre}</span>
                            </td>
                            <td>{m.categoria ?? '—'}</td>
                            <td className="num">
                              <strong>{m.unidadesVendidas}</strong>
                            </td>
                            <td className="num">{m.cantidadPedidos}</td>
                            <td className="num">
                              <strong>{formatMoney(m.ingresosGenerados)}</strong>
                            </td>
                            <td>
                              <div className="spiro-bar-track">
                                <div className="spiro-bar-fill" style={{ width: `${pct}%` }} />
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeTab === 'pendientes' && (
            <section className="spiro-card" aria-label="Pendientes de impresión">
              <div className="spiro-card-header">
                <div>
                  <h2 className="spiro-card-title">Pendientes de impresión</h2>
                  <span className="spiro-secondary-meta">
                    Productos en producción ordenados por fecha estimada de entrega.
                  </span>
                </div>
              </div>

              {pendientes.length === 0 ? (
                <div className="spiro-empty-state">
                  <strong>No hay ítems pendientes de impresión</strong>
                  <span>Todos los pedidos activos están al día.</span>
                </div>
              ) : (
                <div className="spiro-table-wrap">
                  <table className="spiro-table">
                    <thead>
                      <tr>
                        <th>Pedido</th>
                        <th>Producto / Modelo</th>
                        <th>Cliente</th>
                        <th className="num">Cant.</th>
                        <th className="num">Entrega est.</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pendientes.map((item) => (
                        <tr key={item.pedidoProductoId}>
                          <td className="num">
                            <strong>#{item.numeroPedido}</strong>
                          </td>
                          <td>
                            <span className="spiro-primary-name">{item.descripcionProducto}</span>
                            <span className="spiro-secondary-meta">
                              {item.modeloNombre ?? 'Sin modelo vinculado'}
                            </span>
                          </td>
                          <td>{item.clienteDisplay}</td>
                          <td className="num">{item.cantidad}</td>
                          <td className={`num ${item.atrasado ? 'spiro-reportes-overdue' : ''}`}>
                            {formatDateShort(item.fechaEstimada)}
                            {item.atrasado && (
                              <span
                                className="spiro-status-badge spiro-status-badge--danger"
                                style={{ marginLeft: '8px' }}
                              >
                                Atrasado
                              </span>
                            )}
                          </td>
                          <td>
                            <StatusBadge status={item.estadoProducto} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {activeTab === 'saldos' && (
            <section className="spiro-card" aria-label="Saldos pendientes">
              <div className="spiro-card-header">
                <div>
                  <h2 className="spiro-card-title">Saldos pendientes</h2>
                  <span className="spiro-secondary-meta">
                    Pedidos vigentes o entregados con saldo por cobrar o pendientes de cotización.
                  </span>
                </div>
              </div>

              {saldos.length === 0 ? (
                <div className="spiro-empty-state">
                  <strong>Sin saldos pendientes</strong>
                  <span>Todos los pedidos activos se encuentran saldados.</span>
                </div>
              ) : (
                <div className="spiro-table-wrap">
                  <table className="spiro-table">
                    <thead>
                      <tr>
                        <th>Pedido</th>
                        <th>Cliente</th>
                        <th>Estado</th>
                        <th className="num">Entrega est.</th>
                        <th className="num">Total</th>
                        <th className="num">Pagado</th>
                        <th className="num">Saldo adeudado</th>
                        <th>Observación</th>
                      </tr>
                    </thead>
                    <tbody>
                      {saldos.map((s) => (
                        <tr key={s.pedidoId}>
                          <td className="num">
                            <strong>#{s.numeroPedido}</strong>
                          </td>
                          <td>
                            <span className="spiro-primary-name">{s.clienteDisplay}</span>
                          </td>
                          <td>
                            <StatusBadge status={s.estado} />
                          </td>
                          <td className="num">{formatDateShort(s.fechaEstimada)}</td>
                          <td className="num">
                            {s.aCotizar ? (
                              <span className="spiro-status-badge spiro-status-badge--warn">
                                A cotizar
                              </span>
                            ) : (
                              formatMoney(s.montoTotal)
                            )}
                          </td>
                          <td className="num">{formatMoney(s.montoPagado)}</td>
                          <td className="num">
                            <strong>{s.aCotizar ? 'A cotizar' : formatMoney(s.saldoPendiente)}</strong>
                          </td>
                          <td>
                            {s.excepcionEntrega ? (
                              <>
                                <span className="spiro-status-badge spiro-status-badge--warn">
                                  Excepción aplicada
                                </span>
                                {s.notasExcepcion && (
                                  <span className="spiro-secondary-meta">{s.notasExcepcion}</span>
                                )}
                              </>
                            ) : (
                              <span className="spiro-secondary-meta" style={{ margin: 0 }}>
                                Saldo en curso
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </>
      )}

      <ClienteDetalleModal
        open={selectedCliente !== null}
        clienteId={selectedCliente?.clienteId ?? null}
        fallbackName={selectedCliente?.clienteDisplay}
        onClose={() => setSelectedCliente(null)}
      />
    </section>
  );
}
