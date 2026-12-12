import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shared/api/client';
import {
  actualizarCliente,
  crearCliente,
  eliminarCliente,
  listarClientes,
  listarClientesPaginados,
  listarPedidosPorCliente,
  obtenerCliente,
} from './clientesApi';

describe('clientesApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists active clients with and without query string', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify([{ id: 1, nombreCompleto: 'Ana Gómez', apodo: 'Anita', whatsapp: '351', instagram: null, createdAt: '2026-12-01T10:00:00Z' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const all = await listarClientes();
    expect(all).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/clientes', expect.objectContaining({ method: 'GET' }));

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await listarClientes('Ana & Co');
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/v1/clientes?q=Ana%20%26%20Co',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('gets client detail and client orders', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 5, nombreCompleto: 'Ana', apodo: null, whatsapp: null, instagram: null, notas: null, cantidadPedidos: 2, totalGastado: 25000, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ id: 10, numeroPedido: 74, clienteId: 5, clienteDisplay: 'Ana', fechaSolicitado: '2026-12-01', fechaEstimada: '2026-12-15', montoSena: 10000, montoPagado: 10000, montoTotal: 20000, saldoPendiente: 10000, medioPago: 'TRANSFERENCIA', estado: 'PENDIENTE_IMPRESION', tieneExcepcion: false, cantidadProductos: 1 }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const detail = await obtenerCliente(5);
    const orders = await listarPedidosPorCliente(5);

    expect(detail.cantidadPedidos).toBe(2);
    expect(orders[0].numeroPedido).toBe(74);
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/v1/clientes/5', expect.objectContaining({ method: 'GET' }));
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/v1/pedidos?clienteId=5', expect.objectContaining({ method: 'GET' }));
  });

  it('creates, updates, deletes clients and propagates ApiError 409', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 9, nombreCompleto: null, apodo: 'Frida', whatsapp: null, instagram: '@frida', notas: null, cantidadPedidos: 0, totalGastado: 0, createdAt: '2026-12-11T10:00:00Z', updatedAt: '2026-12-11T10:00:00Z' }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 9, nombreCompleto: 'Frida Kahlo', apodo: 'Frida', whatsapp: null, instagram: '@frida', notas: 'VIP', cantidadPedidos: 0, totalGastado: 0, createdAt: '2026-12-11T10:00:00Z', updatedAt: '2026-12-11T10:05:00Z' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 409, code: 'CONFLICT', message: 'Ya existe un cliente activo con ese WhatsApp' }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const created = await crearCliente({ nombreCompleto: null, apodo: 'Frida', whatsapp: null, instagram: '@frida', notas: null });
    expect(created.id).toBe(9);
    expect(fetchMock).toHaveBeenNthCalledWith(1, '/api/v1/clientes', expect.objectContaining({ method: 'POST' }));

    const updated = await actualizarCliente(9, { nombreCompleto: 'Frida Kahlo', apodo: 'Frida', whatsapp: null, instagram: '@frida', notas: 'VIP' });
    expect(updated.nombreCompleto).toBe('Frida Kahlo');
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/v1/clientes/9', expect.objectContaining({ method: 'PUT' }));

    await expect(eliminarCliente(9)).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/v1/clientes/9', expect.objectContaining({ method: 'DELETE' }));

    await expect(crearCliente({ nombreCompleto: 'Dup', apodo: null, whatsapp: '351', instagram: null, notas: null })).rejects.toMatchObject({
      name: 'ApiError',
      status: 409,
      message: 'Ya existe un cliente activo con ese WhatsApp',
    } satisfies Partial<ApiError>);

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          content: [],
          page: 1,
          size: 10,
          totalElements: 14,
          totalPages: 2,
          first: false,
          last: true,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const paged = await listarClientesPaginados({
      page: 1,
      size: 10,
      nombre: 'ana',
      canal: 'whatsapp',
      orden: 'az',
    });
    expect(paged.totalElements).toBe(14);
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/v1/clientes/paginado?page=1&size=10&nombre=ana&canal=whatsapp&orden=az',
      expect.objectContaining({ method: 'GET' }),
    );
  });
});
