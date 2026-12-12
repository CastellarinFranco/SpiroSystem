import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shared/api/client';
import {
  obtenerClientesFrecuentes,
  obtenerModelosMasVendidos,
  obtenerPendientesImpresion,
  obtenerSaldosPendientes,
} from './reportesApi';

describe('reportesApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches frequent clients and best-selling models with optional date range and limit', async () => {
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
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    await obtenerClientesFrecuentes();
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/reportes/clientes-frecuentes',
      expect.objectContaining({ method: 'GET' }),
    );

    await obtenerClientesFrecuentes({
      fechaDesde: '2026-12-01',
      fechaHasta: '2026-12-31',
      limit: 10,
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/reportes/clientes-frecuentes?fechaDesde=2026-12-01&fechaHasta=2026-12-31&limit=10',
      expect.objectContaining({ method: 'GET' }),
    );

    await obtenerModelosMasVendidos({
      fechaDesde: '2026-11-01',
      fechaHasta: '2026-12-12',
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/reportes/modelos-mas-vendidos?fechaDesde=2026-11-01&fechaHasta=2026-12-12',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('fetches operational pending production and balances and propagates ApiError 400', async () => {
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
            status: 400,
            code: 'BAD_REQUEST',
            message: 'La fecha desde no puede ser posterior a la fecha hasta',
          }),
          {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );

    await obtenerPendientesImpresion();
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/reportes/pendientes-impresion',
      expect.objectContaining({ method: 'GET' }),
    );

    await obtenerSaldosPendientes();
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/reportes/saldos-pendientes',
      expect.objectContaining({ method: 'GET' }),
    );

    await expect(
      obtenerClientesFrecuentes({
        fechaDesde: '2026-12-31',
        fechaHasta: '2026-12-01',
      }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
      message: 'La fecha desde no puede ser posterior a la fecha hasta',
    } satisfies Partial<ApiError>);
  });
});
