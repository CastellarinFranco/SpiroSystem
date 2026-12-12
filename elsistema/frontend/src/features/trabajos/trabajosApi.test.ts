import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shared/api/client';
import { actualizarTrabajo, listarTrabajos, obtenerTrabajo } from './trabajosApi';

describe('trabajosApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists print jobs with optional filters and gets a single job', async () => {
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
            id: 10,
            pedidoProductoId: 100,
            descripcionProducto: 'Dragón Articulado',
            estadoProducto: 'PENDIENTE_IMPRESION',
            pedidoId: 74,
            numeroPedido: 74,
            estadoPedido: 'PENDIENTE_IMPRESION',
            fechaEstimada: '2026-12-24',
            clienteDisplay: 'Ana Gómez',
            modeloId: 4,
            modeloNombre: 'Dragón Articulado',
            estado: 'IMPRIMIENDO',
            tipoFilamento: 'PLA Silk Dorado',
            cantidadFilamentoG: 110,
            horasImpresion: 5.5,
            resultadoBitacora: 'BIEN',
            notasTecnicas: 'Brim 6 mm',
            urlFotoResultado: null,
            fechaInicio: '2026-12-11T12:00:00Z',
            fechaFin: null,
            createdAt: '2026-12-10T10:00:00Z',
            updatedAt: '2026-12-11T12:00:00Z',
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );

    await listarTrabajos();
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/trabajos-impresion',
      expect.objectContaining({ method: 'GET' }),
    );

    await listarTrabajos({ estado: 'IMPRIMIENDO', pedidoId: 74, modeloId: 4 });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      '/api/v1/trabajos-impresion?estado=IMPRIMIENDO&pedidoId=74&modeloId=4',
      expect.objectContaining({ method: 'GET' }),
    );

    const job = await obtenerTrabajo(10);
    expect(job.modeloNombre).toBe('Dragón Articulado');
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/trabajos-impresion/10',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('patches print job status and technical fields and propagates ApiError 400', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            id: 10,
            pedidoProductoId: 100,
            descripcionProducto: 'Dragón Articulado',
            estadoProducto: 'PENDIENTE_IMPRESION',
            pedidoId: 74,
            numeroPedido: 74,
            estadoPedido: 'PENDIENTE_IMPRESION',
            fechaEstimada: '2026-12-24',
            clienteDisplay: 'Ana Gómez',
            modeloId: 4,
            modeloNombre: 'Dragón Articulado',
            estado: 'PENDIENTE',
            tipoFilamento: 'PLA Blanco',
            cantidadFilamentoG: 95,
            horasImpresion: 4,
            resultadoBitacora: 'PROBLEMA_DETECTADO',
            notasTecnicas: 'Warping en esquina',
            urlFotoResultado: null,
            fechaInicio: null,
            fechaFin: null,
            createdAt: '2026-12-10T10:00:00Z',
            updatedAt: '2026-12-12T10:00:00Z',
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 400,
            code: 'BAD_REQUEST',
            message: 'La URL de foto de resultado debe comenzar con http:// o https://',
          }),
          {
            status: 400,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );

    const updated = await actualizarTrabajo(10, {
      estado: 'PENDIENTE',
      resultadoBitacora: 'PROBLEMA_DETECTADO',
      notasTecnicas: 'Warping en esquina',
    });
    expect(updated.resultadoBitacora).toBe('PROBLEMA_DETECTADO');
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      '/api/v1/trabajos-impresion/10',
      expect.objectContaining({ method: 'PATCH' }),
    );

    await expect(
      actualizarTrabajo(10, { urlFotoResultado: 'ftp://invalida' }),
    ).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
    } satisfies Partial<ApiError>);
  });
});
