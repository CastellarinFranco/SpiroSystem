import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shared/api/client';
import {
  actualizarEstadoProducto,
  actualizarPedido,
  anularPago,
  cancelarPedido,
  crearPedido,
  eliminarPedido,
  entregarPedido,
  listarPagos,
  listarPedidos,
  listarPedidosPaginados,
  obtenerContadoresPedidos,
  obtenerPedido,
  registrarPago,
} from './pedidosApi';

describe('pedidosApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists orders with query params and fetches order detail', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 74,
            numeroPedido: 74,
            clienteId: 1,
            clienteDisplay: 'Ana Gómez',
            fechaSolicitado: '2026-12-10',
            fechaSenado: '2026-12-10',
            fechaEstimada: '2026-12-24',
            fechaSaldado: null,
            fechaEntregado: null,
            montoSena: 10000,
            montoPagado: 10000,
            montoTotal: 20000,
            saldoPendiente: 10000,
            medioPago: 'TRANSFERENCIA',
            estado: 'PENDIENTE_IMPRESION',
            excepcionSena: false,
            excepcionPlazo: false,
            excepcionEntrega: false,
            notasExcepcion: null,
            notas: null,
            productos: [],
            createdAt: '2026-12-10T10:00:00Z',
            updatedAt: '2026-12-10T10:00:00Z',
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );

    await listarPedidos();
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/pedidos',
      expect.objectContaining({ method: 'GET' }),
    );

    await listarPedidos({
      estado: 'PENDIENTE_IMPRESION',
      clienteId: 1,
      q: 'Ana',
      filtro: 'SALDO_PENDIENTE',
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/pedidos?estado=PENDIENTE_IMPRESION&clienteId=1&q=Ana&filtro=SALDO_PENDIENTE',
      expect.objectContaining({ method: 'GET' }),
    );

    const detail = await obtenerPedido(74);
    expect(detail.numeroPedido).toBe(74);
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/pedidos/74',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('creates, updates, transitions product status, delivers, cancels, and deletes orders', async () => {
    const sampleOrder = {
      id: 75,
      numeroPedido: 75,
      clienteId: 2,
      clienteDisplay: 'Carlos',
      fechaSolicitado: '2026-12-12',
      fechaSenado: null,
      fechaEstimada: '2026-12-26',
      fechaSaldado: null,
      fechaEntregado: null,
      montoSena: 0,
      montoPagado: 0,
      montoTotal: 15000,
      saldoPendiente: 15000,
      medioPago: null,
      estado: 'SOLICITADO',
      excepcionSena: false,
      excepcionPlazo: false,
      excepcionEntrega: false,
      notasExcepcion: null,
      notas: null,
      productos: [],
      createdAt: '2026-12-12T10:00:00Z',
      updatedAt: '2026-12-12T10:00:00Z',
    };

    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify(sampleOrder), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(sampleOrder), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify(sampleOrder), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ...sampleOrder, estado: 'ENTREGADO' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ...sampleOrder, estado: 'ENTREGADO', excepcionEntrega: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ...sampleOrder, estado: 'CANCELADO' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    await crearPedido({
      clienteId: 2,
      productos: [{ descripcionProducto: 'Soporte', cantidad: 1, precioUnitario: 15000 }],
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/pedidos',
      expect.objectContaining({ method: 'POST' }),
    );

    await actualizarPedido(75, {
      clienteId: 2,
      estado: 'PENDIENTE_IMPRESION',
      productos: [{ id: 10, descripcionProducto: 'Soporte', cantidad: 1, precioUnitario: 15000 }],
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/pedidos/75',
      expect.objectContaining({ method: 'PUT' }),
    );

    await actualizarEstadoProducto(75, 10, 'REALIZADO');
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/pedidos/75/productos/10/estado',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ estadoProducto: 'REALIZADO' }),
      }),
    );

    await entregarPedido(75);
    expect(fetchMock).toHaveBeenNthCalledWith(
      4,
      '/api/v1/pedidos/75/entregar',
      expect.objectContaining({ method: 'PATCH' }),
    );

    await entregarPedido(75, { excepcionEntrega: true, notasExcepcion: 'Familiar' });
    expect(fetchMock).toHaveBeenNthCalledWith(
      5,
      '/api/v1/pedidos/75/entregar',
      expect.objectContaining({
        method: 'PATCH',
        body: JSON.stringify({ excepcionEntrega: true, notasExcepcion: 'Familiar' }),
      }),
    );

    await cancelarPedido(75);
    expect(fetchMock).toHaveBeenNthCalledWith(
      6,
      '/api/v1/pedidos/75/cancelar',
      expect.objectContaining({ method: 'PATCH' }),
    );

    await expect(eliminarPedido(75)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenNthCalledWith(
      7,
      '/api/v1/pedidos/75',
      expect.objectContaining({ method: 'DELETE' }),
    );
  });

  it('lists, registers, voids payments and propagates 422/409/400 ApiError metadata', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 3,
            pedidoId: 74,
            tipo: 'SENA',
            monto: 10000,
            medioPago: 'EFECTIVO',
            fechaPago: '2026-12-12',
            observacion: null,
            pedidoMontoPagado: 10000,
            pedidoSaldoPendiente: 10000,
            pedidoMedioPago: 'EFECTIVO',
            pedidoFechaSaldado: null,
            createdAt: '2026-12-12T10:00:00Z',
          }),
          {
            status: 201,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 422,
            code: 'RN-PE-03',
            message: 'La seña es menor al 50% sugerido.',
            confirmationField: 'excepcionSena',
            requiresExceptionConfirmation: true,
          }),
          {
            status: 422,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ status: 409, code: 'CONFLICT', message: 'Número duplicado' }),
          {
            status: 409,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );

    await listarPagos(74);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/pedidos/74/pagos',
      expect.objectContaining({ method: 'GET' }),
    );

    const pago = await registrarPago(74, {
      tipo: 'SENA',
      monto: 10000,
      medioPago: 'EFECTIVO',
    });
    expect(pago.pedidoSaldoPendiente).toBe(10000);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/pedidos/74/pagos',
      expect.objectContaining({ method: 'POST' }),
    );

    await expect(anularPago(74, 3)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/pedidos/74/pagos/3',
      expect.objectContaining({ method: 'DELETE' }),
    );

    await expect(
      crearPedido({
        clienteId: 1,
        estado: 'PENDIENTE_IMPRESION',
        productos: [{ descripcionProducto: 'Mate', cantidad: 1, precioUnitario: 10000 }],
      }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 422,
      confirmationField: 'excepcionSena',
      requiresExceptionConfirmation: true,
    } satisfies Partial<ApiError>);

      await expect(
      crearPedido({
        clienteId: 1,
        numeroPedido: 74,
        productos: [{ descripcionProducto: 'Mate', cantidad: 1, precioUnitario: 10000 }],
      }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      message: 'Número duplicado',
    } satisfies Partial<ApiError>);
  });

  it('fetches paginated orders and quick counters', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            content: [],
            page: 1,
            size: 10,
            totalElements: 12,
            totalPages: 2,
            first: false,
            last: true,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            todos: 12,
            enConsulta: 2,
            porImprimir: 3,
            saldoPendiente: 4,
            entregasSemana: 1,
            atrasados: 0,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            content: [],
            page: 0,
            size: 10,
            totalElements: 12,
            totalPages: 2,
            first: true,
            last: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      );

    const pageRes = await listarPedidosPaginados({
      page: 1,
      size: 10,
      saldo: 'con_saldo',
      medioPago: 'TRANSFERENCIA',
    });
    expect(pageRes.totalElements).toBe(12);
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/pedidos/paginado?page=1&size=10&saldo=con_saldo&medioPago=TRANSFERENCIA',
      expect.objectContaining({ method: 'GET' }),
    );

    const counts = await obtenerContadoresPedidos();
    expect(counts.saldoPendiente).toBe(4);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/pedidos/contadores',
      expect.objectContaining({ method: 'GET' }),
    );

    await listarPedidosPaginados({
      page: 0,
      size: 10,
      orden: 'monto_desc',
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/pedidos/paginado?page=0&size=10&orden=monto_desc',
      expect.objectContaining({ method: 'GET' }),
    );
  });
});
