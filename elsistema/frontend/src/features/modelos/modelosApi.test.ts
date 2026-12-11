import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shared/api/client';
import {
  actualizarModelo,
  crearModelo,
  eliminarModelo,
  listarModelos,
  obtenerBitacoraModelo,
  obtenerModelo,
} from './modelosApi';

describe('modelosApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists models with optional search and category query params', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify([{ id: 1, nombre: 'Dragón', categoria: 'Decoración', urlOrigen: 'https://makerworld.com', rutaArchivoLocal: 'D:\\Spiro\\dragon.stl', urlPublicidadDrive: null, notasTecnicas: 'PLA', createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' }]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const list = await listarModelos({ q: 'Dragón', categoria: 'Decoración' });
    expect(list).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/modelos?q=Drag%C3%B3n&categoria=Decoraci%C3%B3n',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('fetches model detail and print log with optional resultado filter', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 2, nombre: 'Maceta', categoria: 'Mates', urlOrigen: null, rutaArchivoLocal: null, urlPublicidadDrive: null, notasTecnicas: null, createdAt: '2026-12-01T10:00:00Z', updatedAt: '2026-12-01T10:00:00Z' }), {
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
        new Response(JSON.stringify([{ trabajoId: 4, pedidoId: 74, numeroPedido: 74, pedidoProductoId: 8, descripcionProducto: 'Dragón', clienteDisplay: 'Ana', estado: 'IMPRESO', resultadoBitacora: 'PROBLEMA_DETECTADO', tipoFilamento: null, cantidadFilamentoG: null, horasImpresion: null, notasTecnicas: 'Subir cama', urlFotoResultado: null, fechaInicio: null, fechaFin: null, createdAt: '2026-12-10T12:00:00Z' }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const detail = await obtenerModelo(2);
    expect(detail.nombre).toBe('Maceta');

    await obtenerBitacoraModelo(2);
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/v1/modelos/2/bitacora', expect.objectContaining({ method: 'GET' }));

    const filtered = await obtenerBitacoraModelo(2, 'PROBLEMA_DETECTADO');
    expect(filtered[0].resultadoBitacora).toBe('PROBLEMA_DETECTADO');
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      '/api/v1/modelos/2/bitacora?resultado=PROBLEMA_DETECTADO',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('creates, updates, deletes models and propagates ApiError 400', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 12, nombre: 'Casco F1', categoria: null, urlOrigen: null, rutaArchivoLocal: null, urlPublicidadDrive: null, notasTecnicas: null, createdAt: '2026-12-11T10:00:00Z', updatedAt: '2026-12-11T10:00:00Z' }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 12, nombre: 'Casco F1 v2', categoria: 'Llaveros', urlOrigen: null, rutaArchivoLocal: null, urlPublicidadDrive: null, notasTecnicas: null, createdAt: '2026-12-11T10:00:00Z', updatedAt: '2026-12-11T10:01:00Z' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 400, code: 'BAD_REQUEST', message: 'Validacion fallida', details: { urlOrigen: 'La URL de origen debe comenzar con http:// o https://' } }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const created = await crearModelo({ nombre: 'Casco F1', categoria: null, urlOrigen: null, rutaArchivoLocal: null, urlPublicidadDrive: null, notasTecnicas: null });
    expect(created.id).toBe(12);

    const updated = await actualizarModelo(12, { nombre: 'Casco F1 v2', categoria: 'Llaveros', urlOrigen: null, rutaArchivoLocal: null, urlPublicidadDrive: null, notasTecnicas: null });
    expect(updated.categoria).toBe('Llaveros');

    await expect(eliminarModelo(12)).resolves.toBeUndefined();

    await expect(crearModelo({ nombre: 'Bad', categoria: null, urlOrigen: 'ftp://bad', rutaArchivoLocal: null, urlPublicidadDrive: null, notasTecnicas: null })).rejects.toMatchObject({
      name: 'ApiError',
      status: 400,
    } satisfies Partial<ApiError>);
  });
});
