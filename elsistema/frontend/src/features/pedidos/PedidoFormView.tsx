import { type FormEvent, useEffect, useState } from 'react';
import { ApiError } from '../../shared/api/client';
import { ClientePickerModal } from '../../shared/components/ClientePickerModal';
import { PlusIcon, SearchIcon } from '../../shared/components/Icons';
import { ModeloPickerModal } from '../../shared/components/ModeloPickerModal';
import { StatusBadge } from '../../shared/components/StatusBadge';
import { extractHumanErrorMessage, formatMoney } from '../../shared/utils/formatters';
import { ClienteFormModal } from '../clientes/ClienteFormModal';
import { type ClienteDetalle, getClienteDisplayName } from '../clientes/types';
import type { Modelo } from '../modelos/types';
import { ExceptionConfirmModal } from './ExceptionConfirmModal';
import {
  ceilHalfMoney,
  mergeExceptionNotes,
  plus14DaysIso,
  roundMoney,
  todayIso,
} from './pedidoHelpers';
import { actualizarPedido, crearPedido } from './pedidosApi';
import type {
  EstadoPedido,
  EstadoProducto,
  MedioPagoIndividual,
  PedidoDetalle,
  PedidoRequest,
} from './types';

export interface PedidoFormViewProps {
  mode: 'create' | 'edit';
  initialOrder: PedidoDetalle | null;
  onCancel: () => void;
  onSaved: (saved: PedidoDetalle) => void;
}

interface DraftItem {
  key: string;
  id?: number | null;
  modeloId: number | null;
  modeloNombre: string | null;
  descripcionProducto: string;
  cantidadRaw: string;
  precioUnitarioRaw: string;
  rutaArchivoAjustado: string | null;
  estadoProducto?: EstadoProducto;
}

interface SelectedClientInfo {
  id: number;
  displayName: string;
  meta: string;
}

interface PendingServerException {
  field: 'excepcionSena' | 'excepcionPlazo' | 'excepcionEntrega';
  message: string;
  payload: PedidoRequest;
}

function nextKey(): string {
  return `item-${Math.random().toString(36).slice(2, 10)}`;
}

function emptyDraftItem(): DraftItem {
  return {
    key: nextKey(),
    id: null,
    modeloId: null,
    modeloNombre: null,
    descripcionProducto: '',
    cantidadRaw: '1',
    precioUnitarioRaw: '',
    rutaArchivoAjustado: null,
  };
}

function parseStrictCantidad(raw: string): number {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return 0;
  }
  const num = Number(trimmed);
  return Number.isSafeInteger(num) && num >= 1 ? num : 0;
}

function isValidOptionalDecimalPrice(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) {
    return true;
  }
  return /^\d+(\.\d{1,2})?$/.test(trimmed);
}

/**
 * Full-page dedicated order create/edit view with automatic status derivation and inline pickers.
 */
export function PedidoFormView({
  mode,
  initialOrder,
  onCancel,
  onSaved,
}: PedidoFormViewProps) {
  const isEdit = mode === 'edit' && initialOrder !== null;
  const isRetake = mode === 'create' && initialOrder !== null;

  const [selectedClient, setSelectedClient] = useState<SelectedClientInfo | null>(null);
  const [items, setItems] = useState<DraftItem[]>([emptyDraftItem()]);
  const [fechaEstimada, setFechaEstimada] = useState<string>(plus14DaysIso());
  const [notas, setNotas] = useState('');

  // Create-only mutually exclusive payment toggles (both unchecked by default)
  const [abonoSena, setAbonoSena] = useState(false);
  const [abonoTotal, setAbonoTotal] = useState(false);
  const [senaRaw, setSenaRaw] = useState('');
  const [medioPago, setMedioPago] = useState<MedioPagoIndividual>('TRANSFERENCIA');

  // Modals
  const [clientPickerOpen, setClientPickerOpen] = useState(false);
  const [quickClientOpen, setQuickClientOpen] = useState(false);
  const [modelPickerItemKey, setModelPickerItemKey] = useState<string | null>(null);
  const [pendingException, setPendingException] = useState<PendingServerException | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setError(null);
    setSubmitting(false);
    setPendingException(null);
    if (isEdit && initialOrder) {
      setSelectedClient({
        id: initialOrder.clienteId,
        displayName: initialOrder.clienteDisplay,
        meta: 'Cliente vinculado al pedido',
      });
      setItems(
        initialOrder.productos.map((prod) => ({
          key: `existing-${prod.id}`,
          id: prod.id,
          modeloId: prod.modeloId,
          modeloNombre: prod.modeloNombre,
          descripcionProducto: prod.descripcionProducto,
          cantidadRaw: String(prod.cantidad),
          precioUnitarioRaw: prod.precioUnitario !== null ? String(prod.precioUnitario) : '',
          rutaArchivoAjustado: prod.rutaArchivoAjustado,
          estadoProducto: prod.estadoProducto,
        })),
      );
      setFechaEstimada(initialOrder.fechaEstimada ?? '');
      setNotas(initialOrder.notas ?? '');
      setAbonoSena(false);
      setAbonoTotal(false);
      setSenaRaw('');
      setMedioPago('TRANSFERENCIA');
    } else if (isRetake && initialOrder) {
      if (initialOrder.clienteActivo !== false && initialOrder.clienteId) {
        setSelectedClient({
          id: initialOrder.clienteId,
          displayName: initialOrder.clienteDisplay,
          meta: 'Cliente del pedido eliminado',
        });
      } else {
        setSelectedClient(null);
      }
      setItems(
        initialOrder.productos.length > 0
          ? initialOrder.productos.map((prod) => ({
              key: `retake-${prod.id}`,
              id: null,
              modeloId: prod.modeloId,
              modeloNombre: prod.modeloNombre,
              descripcionProducto: prod.descripcionProducto,
              cantidadRaw: String(prod.cantidad),
              precioUnitarioRaw: prod.precioUnitario !== null ? String(prod.precioUnitario) : '',
              rutaArchivoAjustado: prod.rutaArchivoAjustado,
            }))
          : [emptyDraftItem()],
      );
      setFechaEstimada(plus14DaysIso());
      setNotas(initialOrder.notas ?? '');
      setAbonoSena(false);
      setAbonoTotal(false);
      setSenaRaw('');
      setMedioPago('TRANSFERENCIA');
    } else {
      setSelectedClient(null);
      setItems([emptyDraftItem()]);
      setFechaEstimada(plus14DaysIso());
      setNotas('');
      setAbonoSena(false);
      setAbonoTotal(false);
      setSenaRaw('');
      setMedioPago('TRANSFERENCIA');
    }
  }, [isEdit, isRetake, initialOrder]);

  const computedTotal: number | null = (() => {
    const activeItems = items.filter((item) => item.estadoProducto !== 'CANCELADO');
    if (activeItems.length === 0) {
      return isEdit && initialOrder ? initialOrder.montoTotal : null;
    }
    let sum = 0;
    for (const item of activeItems) {
      const trimmed = item.precioUnitarioRaw.trim();
      if (!trimmed) {
        return null;
      }
      if (!isValidOptionalDecimalPrice(trimmed)) {
        return null;
      }
      const price = Number(trimmed);
      if (Number.isNaN(price) || price < 0) {
        return null;
      }
      const qty = Math.max(1, parseStrictCantidad(item.cantidadRaw));
      sum = roundMoney(sum + roundMoney(price * qty));
    }
    return sum;
  })();

  const activeItemsCount = items.filter((item) => item.estadoProducto !== 'CANCELADO').length;
  const canAbonoTotal = computedTotal !== null && computedTotal > 0;

  useEffect(() => {
    if (!canAbonoTotal && abonoTotal) {
      setAbonoTotal(false);
    }
  }, [canAbonoTotal, abonoTotal]);

  const autoEstado: EstadoPedido = isEdit && initialOrder
    ? initialOrder.estado
    : abonoSena || abonoTotal
      ? 'PENDIENTE_IMPRESION'
      : 'SOLICITADO';

  const autoEstadoHint = isEdit
    ? 'Se actualiza automáticamente según los pagos e impresiones.'
    : abonoTotal
      ? 'Abonó el total: pasa a Pendiente de impresión saldado.'
      : abonoSena
        ? 'Abonó seña: pasa automáticamente a Pendiente de impresión.'
        : 'Sin pago inicial: queda en Solicitado.';

  const senaError: string | null = (() => {
    if (isEdit || !abonoSena) {
      return null;
    }
    const trimmed = senaRaw.trim();
    if (!trimmed) {
      return null;
    }
    const val = Number(trimmed);
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed) || Number.isNaN(val) || roundMoney(val) <= 0) {
      return 'Ingresá una seña mayor a cero con hasta 2 decimales.';
    }
    if (computedTotal !== null && roundMoney(val) > computedTotal) {
      return `La seña no puede superar el total del pedido (${formatMoney(computedTotal)}).`;
    }
    return null;
  })();

  const handleQuickClientSaved = (saved: ClienteDetalle) => {
    setQuickClientOpen(false);
    const meta =
      [
        saved.apodo && saved.nombreCompleto ? `Apodo: ${saved.apodo}` : '',
        saved.whatsapp ?? '',
        saved.instagram ?? '',
      ]
        .filter(Boolean)
        .join(' · ') || 'Sin datos de contacto';
    setSelectedClient({
      id: saved.id,
      displayName: getClienteDisplayName(saved),
      meta,
    });
  };

  const handleModelSelected = (modelo: Modelo) => {
    if (!modelPickerItemKey) {
      return;
    }
    setItems((prev) =>
      prev.map((item) =>
        item.key === modelPickerItemKey
          ? {
              ...item,
              modeloId: modelo.id,
              modeloNombre: modelo.nombre,
              descripcionProducto: item.descripcionProducto.trim()
                ? item.descripcionProducto
                : modelo.nombre,
            }
          : item,
      ),
    );
    setModelPickerItemKey(null);
  };

  const submitPayload = async (payload: PedidoRequest): Promise<void> => {
    setSubmitting(true);
    setError(null);
    try {
      const saved =
        isEdit && initialOrder
          ? await actualizarPedido(initialOrder.id, payload)
          : await crearPedido(payload);
      setPendingException(null);
      onSaved(saved);
    } catch (err: unknown) {
      if (err instanceof ApiError && err.confirmationField) {
        const field = err.confirmationField as
          | 'excepcionSena'
          | 'excepcionPlazo'
          | 'excepcionEntrega';
        setPendingException({
          field,
          message: extractHumanErrorMessage(
            err,
            'Confirmá si deseás aplicar una excepción manual para continuar.',
          ),
          payload,
        });
        return;
      }
      setPendingException(null);
      setError(extractHumanErrorMessage(err, 'No se pudo guardar el pedido.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    setError(null);

    if (!selectedClient) {
      setError('Seleccioná o creá un cliente para el pedido.');
      return;
    }
    if (items.filter((it) => it.estadoProducto !== 'CANCELADO').length === 0) {
      setError('El pedido debe conservar al menos un producto activo (no cancelado).');
      return;
    }
    if (items.some((it) => !it.descripcionProducto.trim())) {
      setError('Completá la descripción de cada producto.');
      return;
    }
    if (items.some((it) => parseStrictCantidad(it.cantidadRaw) < 1)) {
      setError('La cantidad de cada producto debe ser un número entero mayor o igual a 1.');
      return;
    }
    if (items.some((it) => !isValidOptionalDecimalPrice(it.precioUnitarioRaw))) {
      setError('El precio unitario debe ser un importe positivo con hasta 2 decimales.');
      return;
    }

    let montoSena: number | null = null;
    let montoPagado: number | null = null;
    let effectiveMedioPago: MedioPagoIndividual | null = null;
    let fechaSenado: string | null = isEdit && initialOrder ? initialOrder.fechaSenado : null;

    if (!isEdit && abonoSena) {
      const trimmedSena = senaRaw.trim();
      const parsedSena = Number(trimmedSena);
      if (
        !trimmedSena ||
        !/^\d+(\.\d{1,2})?$/.test(trimmedSena) ||
        Number.isNaN(parsedSena) ||
        roundMoney(parsedSena) <= 0
      ) {
        setError('Ingresá una seña mayor a cero con hasta 2 decimales o desmarcá "Abonó seña".');
        return;
      }
      if (senaError) {
        setError(senaError);
        return;
      }
      montoSena = roundMoney(parsedSena);
      montoPagado = roundMoney(parsedSena);
      effectiveMedioPago = medioPago;
      fechaSenado = todayIso();
    } else if (!isEdit && abonoTotal) {
      if (computedTotal === null || computedTotal <= 0) {
        setError('Definí el precio de todos los productos para marcar "Abonó total".');
        return;
      }
      montoSena = 0;
      montoPagado = roundMoney(computedTotal);
      effectiveMedioPago = medioPago;
      fechaSenado = null;
    }

    const payload: PedidoRequest = {
      ...(isEdit && initialOrder ? { numeroPedido: initialOrder.numeroPedido } : {}),
      clienteId: selectedClient.id,
      fechaSolicitado: isEdit && initialOrder ? initialOrder.fechaSolicitado : todayIso(),
      fechaSenado,
      fechaEstimada: fechaEstimada.trim() ? fechaEstimada.trim() : null,
      montoTotal: computedTotal,
      ...(!isEdit && montoPagado !== null
        ? {
            montoSena,
            montoPagado,
            medioPago: effectiveMedioPago,
          }
        : {}),
      estado: autoEstado,
      ...(isEdit && initialOrder
        ? {
            excepcionSena: initialOrder.excepcionSena,
            excepcionPlazo: initialOrder.excepcionPlazo,
            excepcionEntrega: initialOrder.excepcionEntrega,
            notasExcepcion: initialOrder.notasExcepcion,
          }
        : {}),
      notas: notas.trim() ? notas.trim() : null,
      productos: items.map((item) => ({
        ...(item.id ? { id: item.id } : {}),
        modeloId: item.modeloId,
        descripcionProducto: item.descripcionProducto.trim(),
        cantidad: parseStrictCantidad(item.cantidadRaw),
        precioUnitario: item.precioUnitarioRaw.trim()
          ? roundMoney(Number(item.precioUnitarioRaw.trim()))
          : null,
        rutaArchivoAjustado: item.rutaArchivoAjustado,
        ...(isEdit && item.estadoProducto ? { estadoProducto: item.estadoProducto } : {}),
      })),
    };

    await submitPayload(payload);
  };

  const handleConfirmException = async (notasExc: string | null) => {
    if (!pendingException || submitting) {
      return;
    }
    const mergedNotes = mergeExceptionNotes(pendingException.payload.notasExcepcion, notasExc);
    const nextPayload: PedidoRequest = {
      ...pendingException.payload,
      [pendingException.field]: true,
      ...(mergedNotes ? { notasExcepcion: mergedNotes } : {}),
    };
    await submitPayload(nextPayload);
  };

  return (
    <section className="spiro-form-page-wrap" aria-label={isEdit ? 'Editar pedido' : 'Nuevo pedido'}>
      <div className="spiro-form-page-header">
        <div className="spiro-form-page-title-group">
          <button type="button" className="spiro-btn spiro-btn--neutral" onClick={onCancel}>
            Volver a pedidos
          </button>
          <div>
            <h1 className="spiro-view-title">
              {isEdit && initialOrder
                ? `Editar pedido #${initialOrder.numeroPedido}`
                : isRetake
                  ? 'Retomar como nuevo pedido'
                  : 'Nuevo pedido'}
            </h1>
            <span className="spiro-secondary-meta">
              {isEdit && initialOrder
                ? `Modificá productos, fecha estimada o notas de ${initialOrder.clienteDisplay}.`
                : isRetake
                  ? 'Revisá los datos precargados del pedido eliminado. Al guardar se crea un nuevo pedido con el próximo número.'
                  : 'Cargá el cliente, los productos y marcá si abonó seña o total.'}
            </span>
          </div>
        </div>
      </div>

      <form className="spiro-card" onSubmit={(event) => void handleSubmit(event)} noValidate>
        {isRetake && (selectedClient === null || items.some((i) => !i.precioUnitarioRaw.trim())) && (
          <div style={{ padding: 'var(--space-5) var(--space-5) 0' }}>
            <div className="spiro-alert spiro-alert--warn" role="status" style={{ marginBottom: 0 }}>
              Revisá y completá los datos faltantes (como cliente o precios) antes de guardar el nuevo pedido.
            </div>
          </div>
        )}
        {error && (
          <div style={{ padding: 'var(--space-5) var(--space-5) 0' }}>
            <div className="spiro-alert" role="alert" style={{ marginBottom: 0 }}>
              {error}
            </div>
          </div>
        )}

        <div className="spiro-form-section">
          <h2 className="spiro-form-section-title">1. Cliente</h2>
          <div className="spiro-client-picker-box">
            <div>
              <strong style={{ display: 'block', fontSize: 'var(--text-base)' }}>
                {selectedClient ? selectedClient.displayName : 'Ningún cliente seleccionado'}
              </strong>
              <span className="spiro-secondary-meta">
                {selectedClient
                  ? selectedClient.meta
                  : 'Elegí uno existente o creá uno nuevo sin salir del pedido.'}
              </span>
            </div>
            <div className="spiro-client-picker-actions">
              <button
                type="button"
                className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                onClick={() => setClientPickerOpen(true)}
              >
                <SearchIcon size={14} />
                Buscar cliente
              </button>
              <button
                type="button"
                className="spiro-btn spiro-btn--wine spiro-btn--sm"
                onClick={() => setQuickClientOpen(true)}
              >
                <PlusIcon size={14} />
                Nuevo cliente
              </button>
            </div>
          </div>
        </div>

        <div className="spiro-form-section">
          <div className="spiro-section-head-row" style={{ marginTop: 0 }}>
            <h2 className="spiro-form-section-title" style={{ margin: 0 }}>
              2. Productos del pedido
            </h2>
            <button
              type="button"
              className="spiro-btn spiro-btn--neutral spiro-btn--sm"
              onClick={() => setItems((prev) => [...prev, emptyDraftItem()])}
            >
              <PlusIcon size={14} />
              Agregar producto
            </button>
          </div>

          {items.map((item, idx) => {
            const trimmedPrice = item.precioUnitarioRaw.trim();
            const parsedPrice = trimmedPrice ? Number(trimmedPrice) : null;
            const effectiveQty = Math.max(1, parseStrictCantidad(item.cantidadRaw));
            const subtotal =
              parsedPrice !== null && !Number.isNaN(parsedPrice) && parsedPrice >= 0
                ? formatMoney(parsedPrice * effectiveQty)
                : 'A cotizar';
            const isItemCanceled = item.estadoProducto === 'CANCELADO';

            return (
              <div
                key={item.key}
                className="spiro-item-editor-row"
                style={isItemCanceled ? { opacity: 0.7 } : undefined}
              >
                <div className="spiro-field">
                  <label htmlFor={`item-desc-${item.key}`}>Producto / descripción *</label>
                  <input
                    id={`item-desc-${item.key}`}
                    className="spiro-input"
                    type="text"
                    maxLength={200}
                    placeholder="Ej: Dragón Articulado 25cm"
                    value={item.descripcionProducto}
                    onChange={(e) => {
                      const val = e.target.value;
                      setItems((prev) =>
                        prev.map((row) =>
                          row.key === item.key ? { ...row, descripcionProducto: val } : row,
                        ),
                      );
                    }}
                  />
                  <div className="spiro-item-model-row">
                    {isItemCanceled && <StatusBadge status="CANCELADO" />}
                    {item.modeloNombre ? (
                      <span className="spiro-model-chip">
                        Modelo: {item.modeloNombre}
                        <button
                          type="button"
                          className="spiro-model-chip-clear"
                          aria-label={`Quitar modelo del producto ${idx + 1}`}
                          onClick={() =>
                            setItems((prev) =>
                              prev.map((row) =>
                                row.key === item.key
                                  ? { ...row, modeloId: null, modeloNombre: null }
                                  : row,
                              ),
                            )
                          }
                        >
                          ×
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="spiro-btn spiro-btn--ghost spiro-btn--sm"
                        onClick={() => setModelPickerItemKey(item.key)}
                      >
                        <SearchIcon size={13} />
                        Vincular modelo
                      </button>
                    )}
                  </div>
                </div>

                <div className="spiro-field">
                  <label htmlFor={`item-cant-${item.key}`}>Cantidad *</label>
                  <input
                    id={`item-cant-${item.key}`}
                    className="spiro-input"
                    type="number"
                    min="1"
                    step="1"
                    style={{ textAlign: 'center' }}
                    value={item.cantidadRaw}
                    onChange={(e) => {
                      const val = e.target.value;
                      setItems((prev) =>
                        prev.map((row) =>
                          row.key === item.key ? { ...row, cantidadRaw: val } : row,
                        ),
                      );
                    }}
                  />
                </div>

                <div className="spiro-field">
                  <label htmlFor={`item-precio-${item.key}`}>Precio unitario ($)</label>
                  <input
                    id={`item-precio-${item.key}`}
                    className="spiro-input"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="A cotizar"
                    value={item.precioUnitarioRaw}
                    onChange={(e) => {
                      const val = e.target.value;
                      setItems((prev) =>
                        prev.map((row) =>
                          row.key === item.key ? { ...row, precioUnitarioRaw: val } : row,
                        ),
                      );
                    }}
                  />
                </div>

                <div className="spiro-field">
                  <label>Subtotal</label>
                  <div className="spiro-item-subtotal-box">{subtotal}</div>
                </div>

                <button
                  type="button"
                  className="spiro-btn spiro-btn--danger spiro-btn--sm"
                  disabled={items.length <= 1 || (!isItemCanceled && activeItemsCount <= 1)}
                  onClick={() =>
                    setItems((prev) => prev.filter((row) => row.key !== item.key))
                  }
                >
                  Quitar
                </button>
              </div>
            );
          })}
        </div>

        <div className="spiro-form-section">
          <h2 className="spiro-form-section-title">3. Entrega, pago inicial y notas</h2>
          <div className="spiro-modal-grid">
            <div className="spiro-field">
              <label htmlFor="pf-fecha-est">Fecha estimada de entrega (+14 días editable)</label>
              <input
                id="pf-fecha-est"
                className="spiro-input"
                type="date"
                value={fechaEstimada}
                onChange={(e) => setFechaEstimada(e.target.value)}
              />
            </div>

            <div className="spiro-field">
              <label>Estado automático del pedido</label>
              <div className="spiro-auto-state-box">
                <StatusBadge status={autoEstado} />
                <span className="spiro-secondary-meta" style={{ margin: 0 }}>
                  {autoEstadoHint}
                </span>
              </div>
            </div>
          </div>

          {!isEdit ? (
            <div className="spiro-toggle-card">
              <div className="spiro-payment-choice-row">
                <label className="spiro-checkbox-option">
                  <input
                    type="checkbox"
                    checked={abonoSena}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAbonoSena(checked);
                      if (checked) {
                        setAbonoTotal(false);
                      } else {
                        setSenaRaw('');
                      }
                    }}
                  />
                  <span>
                    <strong>Abonó seña</strong>
                    <span className="spiro-secondary-meta">
                      Pasa a Pendiente de impresión con el monto de seña ingresado.
                    </span>
                  </span>
                </label>

                <label className="spiro-checkbox-option">
                  <input
                    type="checkbox"
                    checked={abonoTotal}
                    disabled={!canAbonoTotal}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAbonoTotal(checked);
                      if (checked) {
                        setAbonoSena(false);
                        setSenaRaw('');
                      }
                    }}
                  />
                  <span>
                    <strong>Abonó total</strong>
                    <span className="spiro-secondary-meta">
                      {canAbonoTotal
                        ? `Registra ${formatMoney(computedTotal)} abonados (saldo $ 0,00) y pasa a Pendiente de impresión.`
                        : 'Completá el precio unitario de los productos para habilitar Abonó total.'}
                    </span>
                  </span>
                </label>
              </div>

              {(abonoSena || abonoTotal) && (
                <div className="spiro-sena-fields-grid">
                  {abonoSena ? (
                    <div className="spiro-field">
                      <label htmlFor="pf-sena-monto">Seña abonada ($)</label>
                      <div className="spiro-input-with-action">
                        <input
                          id="pf-sena-monto"
                          className={`spiro-input ${senaError ? 'spiro-input--invalid' : ''}`}
                          type="number"
                          min="0.01"
                          max={canAbonoTotal ? computedTotal : undefined}
                          step="0.01"
                          placeholder="Ej: 10000"
                          value={senaRaw}
                          onChange={(e) => setSenaRaw(e.target.value)}
                        />
                        <button
                          type="button"
                          className="spiro-btn spiro-btn--neutral spiro-btn--sm"
                          style={{ whiteSpace: 'nowrap' }}
                          disabled={!canAbonoTotal}
                          onClick={() => {
                            if (computedTotal !== null && computedTotal > 0) {
                              setSenaRaw(String(ceilHalfMoney(computedTotal)));
                            }
                          }}
                        >
                          Usar 50% sugerido
                        </button>
                      </div>
                      {senaError && (
                        <span className="spiro-field-error" role="alert">
                          {senaError}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className="spiro-field">
                      <label>Monto a cobrar (100%)</label>
                      <div
                        className="spiro-item-subtotal-box"
                        style={{ justifyContent: 'flex-start' }}
                      >
                        {canAbonoTotal ? formatMoney(computedTotal) : 'A cotizar'}
                      </div>
                    </div>
                  )}

                  <div className="spiro-field">
                    <label htmlFor="pf-medio-pago">Medio de pago</label>
                    <select
                      id="pf-medio-pago"
                      className="spiro-select"
                      value={medioPago}
                      onChange={(e) => setMedioPago(e.target.value as MedioPagoIndividual)}
                    >
                      <option value="TRANSFERENCIA">Transferencia</option>
                      <option value="EFECTIVO">Efectivo</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="spiro-secondary-meta" style={{ marginTop: 'var(--space-3)' }}>
              Para registrar nuevos cobros o cambiar el estado usá &quot;Cambiar estado&quot; o el
              panel de detalle del pedido.
            </p>
          )}

          <div className="spiro-field" style={{ marginTop: 'var(--space-4)' }}>
            <label htmlFor="pf-notas">Notas del pedido</label>
            <textarea
              id="pf-notas"
              className="spiro-textarea"
              placeholder="Color de filamento, aclaraciones de entrega..."
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
            />
          </div>
        </div>

        <div className="spiro-form-footer-bar">
          <div className="spiro-summary-metrics">
            <div className="spiro-summary-metric">
              <span className="spiro-summary-metric-label">Total estimado</span>
              <span className="spiro-summary-metric-value" data-testid="pedido-total-estimado">
                {computedTotal === null ? 'A cotizar' : formatMoney(computedTotal)}
              </span>
            </div>
            <div className="spiro-summary-metric">
              <span className="spiro-summary-metric-label">Seña sugerida (50%)</span>
              <span
                className="spiro-summary-metric-value spiro-summary-metric-value--gold"
                data-testid="pedido-sena-sugerida"
              >
                {computedTotal === null ? 'A definir' : formatMoney(ceilHalfMoney(computedTotal))}
              </span>
            </div>
          </div>

          <div className="spiro-form-footer-actions">
            <button
              type="button"
              className="spiro-btn spiro-btn--neutral"
              disabled={submitting}
              onClick={onCancel}
            >
              Cancelar
            </button>
            <button type="submit" className="spiro-btn spiro-btn--wine" disabled={submitting}>
              {submitting ? 'Guardando...' : isEdit ? 'Guardar cambios' : 'Guardar pedido'}
            </button>
          </div>
        </div>
      </form>

      <ClientePickerModal
        open={clientPickerOpen}
        onClose={() => setClientPickerOpen(false)}
        onSelect={(cli) => {
          const meta =
            [
              cli.apodo && cli.nombreCompleto ? `Apodo: ${cli.apodo}` : '',
              cli.whatsapp ?? '',
              cli.instagram ?? '',
            ]
              .filter(Boolean)
              .join(' · ') || 'Sin datos de contacto';
          setSelectedClient({
            id: cli.id,
            displayName: getClienteDisplayName(cli),
            meta,
          });
        }}
      />

      <ClienteFormModal
        open={quickClientOpen}
        mode="create"
        onClose={() => setQuickClientOpen(false)}
        onSaved={handleQuickClientSaved}
      />

      <ModeloPickerModal
        open={modelPickerItemKey !== null}
        onClose={() => setModelPickerItemKey(null)}
        onSelect={handleModelSelected}
      />

      <ExceptionConfirmModal
        open={pendingException !== null}
        message={pendingException?.message ?? ''}
        busy={submitting}
        onCancel={() => setPendingException(null)}
        onConfirm={(notesExc) => void handleConfirmException(notesExc)}
      />
    </section>
  );
}
