import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Modelo } from './types';
import { ModelosView } from './ModelosView';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const SAMPLE_MODELOS = [
  {
    id: 1,
    nombre: 'Dragón Articulado 25cm',
    categoria: 'Decoración',
    urlOrigen: 'https://makerworld.com/dragon',
    rutaArchivoLocal: 'D:\\Spiro\\STL\\Dragones\\dragon_v3.stl',
    urlPublicidadDrive: 'https://drive.google.com/dragon',
    notasTecnicas: 'Usar brim de 6 mm en la primera capa.',
    createdAt: '2026-12-10T10:00:00Z',
    updatedAt: '2026-12-10T10:00:00Z',
  },
  {
    id: 2,
    nombre: 'Mate Imperial Spiro',
    categoria: 'Mates',
    urlOrigen: null,
    rutaArchivoLocal: 'D:\\Spiro\\STL\\Mates\\imperial.3mf',
    urlPublicidadDrive: 'https://drive.google.com/mate',
    notasTecnicas: null,
    createdAt: '2026-12-09T10:00:00Z',
    updatedAt: '2026-12-09T10:00:00Z',
  },
];

describe('ModelosView', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts at full width, filters by text/category/resource, opens external links, and copies local path', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/modelos') {
        return jsonResponse(SAMPLE_MODELOS);
      }
      if (url === '/api/v1/modelos?categoria=Mates') {
        return jsonResponse([SAMPLE_MODELOS[1]]);
      }
      if (url.startsWith('/api/v1/modelos?')) {
        return jsonResponse(SAMPLE_MODELOS);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    const { container } = render(<ModelosView />);

    expect(await screen.findByText('Dragón Articulado 25cm')).toBeInTheDocument();
    expect(screen.getByText('Mate Imperial Spiro')).toBeInTheDocument();
    expect(container.querySelector('.spiro-workspace-grid--split')).not.toBeInTheDocument();

    const originLink = screen.getByRole('link', { name: /Enlace de origen/i });
    expect(originLink).toHaveAttribute('target', '_blank');
    expect(originLink).toHaveAttribute('rel', 'noopener noreferrer');

    await user.click(screen.getAllByRole('button', { name: 'Copiar ruta' })[0]);
    expect(writeText).toHaveBeenCalledWith('D:\\Spiro\\STL\\Dragones\\dragon_v3.stl');
    expect(await screen.findByText('Copiada')).toBeInTheDocument();

    // Filter by category via backend query param while preserving options
    await user.selectOptions(screen.getByLabelText('Categoría'), 'Mates');
    await waitFor(() => {
      expect(screen.queryByText('Dragón Articulado 25cm')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Mate Imperial Spiro')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Decoración' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(await screen.findByText('Dragón Articulado 25cm')).toBeInTheDocument();

    // Client-side resource filter
    await user.selectOptions(screen.getByLabelText('Recursos'), 'origen');
    expect(screen.getByText('Dragón Articulado 25cm')).toBeInTheDocument();
    expect(screen.queryByText('Mate Imperial Spiro')).not.toBeInTheDocument();
  });

  it('expands detail panel on selection, filters technical print log, renders null fallbacks, and collapses on close', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/modelos') {
        return jsonResponse(SAMPLE_MODELOS);
      }
      if (url === '/api/v1/modelos/1/bitacora') {
        return jsonResponse([
          {
            trabajoId: 10,
            pedidoId: 74,
            numeroPedido: 74,
            pedidoProductoId: 20,
            descripcionProducto: 'Dragón dorado',
            clienteDisplay: 'Ana Gómez',
            estado: 'IMPRESO',
            resultadoBitacora: 'BIEN',
            tipoFilamento: 'PLA Silk Dorado',
            cantidadFilamentoG: 110,
            horasImpresion: 5.5,
            notasTecnicas: 'Impecable con brim.',
            urlFotoResultado: null,
            fechaInicio: '2026-12-11T08:00:00Z',
            fechaFin: '2026-12-11T13:30:00Z',
            createdAt: '2026-12-11T08:00:00Z',
          },
        ]);
      }
      if (url === '/api/v1/modelos/1/bitacora?resultado=CON_DETALLES') {
        return jsonResponse([
          {
            trabajoId: 5,
            pedidoId: 68,
            numeroPedido: 68,
            pedidoProductoId: 11,
            descripcionProducto: 'Dragón negro',
            clienteDisplay: 'Frida',
            estado: 'IMPRESO',
            resultadoBitacora: 'CON_DETALLES',
            tipoFilamento: null,
            cantidadFilamentoG: null,
            horasImpresion: null,
            notasTecnicas: 'Detalle leve en cola.',
            urlFotoResultado: null,
            fechaInicio: null,
            fechaFin: null,
            createdAt: '2026-12-04T10:00:00Z',
          },
        ]);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const user = userEvent.setup();
    const { container } = render(<ModelosView />);

    await screen.findByText('Dragón Articulado 25cm');
    await user.click(screen.getByText('Dragón Articulado 25cm'));

    expect(container.querySelector('.spiro-workspace-grid--split')).toBeInTheDocument();
    const detail = screen.getByLabelText('Detalle del modelo');
    expect(await within(detail).findByText('Impecable con brim.')).toBeInTheDocument();
    expect(within(detail).getByText(/Usar brim de 6 mm/)).toBeInTheDocument();

    expect(within(detail).queryByRole('button', { name: 'Problema detectado' })).not.toBeInTheDocument();
    await user.click(within(detail).getByRole('button', { name: 'Con detalles' }));
    expect(await within(detail).findByText('Detalle leve en cola.')).toBeInTheDocument();
    expect(within(detail).getByText(/Filamento: —/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/modelos/1/bitacora?resultado=CON_DETALLES',
      expect.anything(),
    );

    await user.click(within(detail).getByRole('button', { name: 'Cerrar detalle' }));
    expect(container.querySelector('.spiro-workspace-grid--split')).not.toBeInTheDocument();
  });

  it('creates a name-only model, validates invalid URLs, discards cancelled edits, and deletes cleanly', async () => {
    let putCalls = 0;
    const modelList: Modelo[] = [...SAMPLE_MODELOS];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url === '/api/v1/modelos' && method === 'GET') {
        return jsonResponse(modelList);
      }
      if (url === '/api/v1/modelos' && method === 'POST') {
        const created = {
          id: 3,
          nombre: 'Llavero F1',
          categoria: null,
          urlOrigen: null,
          rutaArchivoLocal: null,
          urlPublicidadDrive: null,
          notasTecnicas: null,
          createdAt: '2026-12-11T17:00:00Z',
          updatedAt: '2026-12-11T17:00:00Z',
        };
        modelList.push(created);
        return jsonResponse(created, 201);
      }
      if (url === '/api/v1/modelos/3/bitacora') {
        return jsonResponse([]);
      }
      if (url === '/api/v1/modelos/2' && method === 'PUT') {
        putCalls++;
        return jsonResponse(SAMPLE_MODELOS[1]);
      }
      if (url === '/api/v1/modelos/2' && method === 'DELETE') {
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<ModelosView />);

    await screen.findByText('Mate Imperial Spiro');
    await user.click(screen.getByRole('button', { name: /Nuevo modelo/i }));

    let dialog = screen.getByRole('dialog', { name: 'Nuevo modelo' });
    await user.type(within(dialog).getByLabelText(/Nombre del modelo/i), 'Llavero F1');
    await user.type(within(dialog).getByLabelText(/Enlace de origen/i), 'ftp://invalido');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar modelo' }));

    expect(within(dialog).getByRole('alert')).toHaveTextContent(/http:\/\/ o https:\/\//i);

    await user.clear(within(dialog).getByLabelText(/Enlace de origen/i));
    await user.click(within(dialog).getByRole('button', { name: 'Guardar modelo' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getAllByText('Llavero F1').length).toBeGreaterThanOrEqual(1);

    // Edit then cancel without calling PUT
    const mateCard = screen.getByText('Mate Imperial Spiro').closest('article') as HTMLElement;
    await user.click(within(mateCard).getByRole('button', { name: 'Editar' }));
    dialog = screen.getByRole('dialog', { name: 'Editar modelo' });
    await user.type(within(dialog).getByLabelText(/Nombre del modelo/i), ' Editado');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(putCalls).toBe(0);
    expect(screen.getByText('Mate Imperial Spiro')).toBeInTheDocument();

    // Delete model
    await user.click(within(mateCard).getByRole('button', { name: 'Eliminar' }));
    const confirmDlg = screen.getByRole('dialog', { name: '¿Eliminar Mate Imperial Spiro?' });
    await user.click(within(confirmDlg).getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => {
      expect(screen.queryByText('Mate Imperial Spiro')).not.toBeInTheDocument();
    });
  });

  it('renders Sin evaluar instead of an empty StatusBadge when bitacora resultadoBitacora is null', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/modelos') {
        return jsonResponse(SAMPLE_MODELOS);
      }
      if (url === '/api/v1/modelos/1/bitacora') {
        return jsonResponse([
          {
            trabajoId: 99,
            pedidoId: 88,
            numeroPedido: 88,
            pedidoProductoId: 199,
            descripcionProducto: 'Dragón prueba',
            clienteDisplay: 'Carlos',
            estado: 'PENDIENTE',
            resultadoBitacora: null,
            tipoFilamento: null,
            cantidadFilamentoG: null,
            horasImpresion: null,
            notasTecnicas: 'Pendiente de evaluación.',
            urlFotoResultado: null,
            fechaInicio: null,
            fechaFin: null,
            createdAt: '2026-12-12T10:00:00Z',
          },
        ]);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const user = userEvent.setup();
    render(<ModelosView />);

    await screen.findByText('Dragón Articulado 25cm');
    await user.click(screen.getByText('Dragón Articulado 25cm'));

    const detail = screen.getByLabelText('Detalle del modelo');
    expect(await within(detail).findByText('Sin evaluar')).toBeInTheDocument();
  });

  it('does not show Copiada on clipboard failure, renders Ver foto link, and hides detail when resource filter excludes selected', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/modelos') {
        return jsonResponse(SAMPLE_MODELOS);
      }
      if (url === '/api/v1/modelos/2/bitacora') {
        return jsonResponse([
          {
            trabajoId: 100,
            pedidoId: 89,
            numeroPedido: 89,
            pedidoProductoId: 200,
            descripcionProducto: 'Mate Imperial Spiro',
            clienteDisplay: 'Ana Gómez',
            estado: 'IMPRESO',
            resultadoBitacora: 'BIEN',
            tipoFilamento: 'PLA Negro',
            cantidadFilamentoG: 95,
            horasImpresion: 4,
            notasTecnicas: 'Terminación brillante.',
            urlFotoResultado: 'https://drive.google.com/foto-mate.jpg',
            fechaInicio: '2026-12-12T08:00:00Z',
            fechaFin: '2026-12-12T12:00:00Z',
            createdAt: '2026-12-12T08:00:00Z',
          },
        ]);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('Clipboard denied'));

    const user = userEvent.setup();
    const { container } = render(<ModelosView />);

    await screen.findByText('Mate Imperial Spiro');
    const copyBtns = screen.getAllByRole('button', { name: 'Copiar ruta' });
    await user.click(copyBtns[1]);
    expect(screen.queryByText('Copiada')).not.toBeInTheDocument();

    await user.click(screen.getByText('Mate Imperial Spiro'));
    const detail = screen.getByLabelText('Detalle del modelo');
    const fotoLink = await within(detail).findByRole('link', { name: /Ver foto/i });
    expect(fotoLink).toHaveAttribute('href', 'https://drive.google.com/foto-mate.jpg');
    expect(fotoLink).toHaveAttribute('target', '_blank');

    // Filter by 'origen' excludes model #2 (urlOrigen: null) -> detail panel must close
    await user.selectOptions(screen.getByLabelText('Recursos'), 'origen');
    expect(container.querySelector('.spiro-workspace-grid--split')).not.toBeInTheDocument();
  });
});
