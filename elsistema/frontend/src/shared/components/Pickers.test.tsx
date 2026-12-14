import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClientePickerModal } from './ClientePickerModal';
import { ModeloPickerModal } from './ModeloPickerModal';

describe('ClientePickerModal and ModeloPickerModal', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('searches and selects an existing client, and binds a newly created client via ClienteFormModal', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.startsWith('/api/v1/clientes') && method === 'GET') {
        return new Response(
          JSON.stringify([
            {
              id: 1,
              nombreCompleto: 'Ana Gómez',
              apodo: 'Anita',
              whatsapp: '+54 9 351 444-5555',
              instagram: '@anita.3d',
              createdAt: '2026-12-01T10:00:00Z',
            },
            {
              id: 2,
              nombreCompleto: null,
              apodo: 'Toto',
              whatsapp: null,
              instagram: '@toto',
              createdAt: '2026-12-02T10:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url === '/api/v1/clientes' && method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 9,
            nombreCompleto: 'Sofía Méndez',
            apodo: 'Sofi',
            whatsapp: '+54 9 351 999-0000',
            instagram: null,
            notas: null,
            cantidadPedidos: 0,
            totalGastado: 0,
            createdAt: '2026-12-12T10:00:00Z',
            updatedAt: '2026-12-12T10:00:00Z',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const onSelect = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();

    const { rerender } = render(
      <ClientePickerModal open onClose={onClose} onSelect={onSelect} />,
    );

    const dialog = await screen.findByRole('dialog', { name: 'Buscar cliente' });
    await waitFor(() => {
      expect(within(dialog).getByText('Ana Gómez')).toBeInTheDocument();
    });

    await user.type(within(dialog).getByPlaceholderText(/Buscar por nombre/i), 'gomez');
    expect(within(dialog).getByText('Ana Gómez')).toBeInTheDocument();
    expect(within(dialog).queryByText('Toto')).not.toBeInTheDocument();
    await user.clear(within(dialog).getByPlaceholderText(/Buscar por nombre/i));

    await user.type(within(dialog).getByPlaceholderText(/Buscar por nombre/i), 'Toto');
    expect(within(dialog).queryByText('Ana Gómez')).not.toBeInTheDocument();
    expect(within(dialog).getByText('Toto')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Elegir' }));
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: 2, apodo: 'Toto' }),
    );

    // Inline "Nuevo cliente" closes picker and opens ClienteFormModal without stacking
    rerender(<ClientePickerModal open onClose={onClose} onSelect={onSelect} />);
    const pickerAgain = await screen.findByRole('dialog', { name: 'Buscar cliente' });
    await user.click(within(pickerAgain).getByRole('button', { name: 'Nuevo cliente' }));

    expect(screen.queryByRole('dialog', { name: 'Buscar cliente' })).not.toBeInTheDocument();
    const createDialog = await screen.findByRole('dialog', { name: 'Nuevo cliente' });
    await user.type(within(createDialog).getByLabelText('Nombre completo'), 'Sofía Méndez');
    await user.type(within(createDialog).getByLabelText('Apodo'), 'Sofi');
    await user.click(within(createDialog).getByRole('button', { name: 'Guardar cliente' }));

    await waitFor(() => {
      expect(onSelect).toHaveBeenCalledWith(
        expect.objectContaining({ id: 9, nombreCompleto: 'Sofía Méndez', apodo: 'Sofi' }),
      );
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/clientes',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('searches and selects an existing model, and binds a newly created model via ModeloFormModal', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.startsWith('/api/v1/modelos') && method === 'GET') {
        return new Response(
          JSON.stringify([
            {
              id: 4,
              nombre: 'Dragón Articulado 25cm',
              categoria: 'Decoración',
              urlOrigen: null,
              rutaArchivoLocal: null,
              urlPublicidadDrive: null,
              notasTecnicas: null,
              createdAt: '2026-12-01T10:00:00Z',
              updatedAt: '2026-12-01T10:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url === '/api/v1/modelos' && method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 12,
            nombre: 'Mate Imperial Spiro',
            categoria: 'Mates',
            urlOrigen: null,
            rutaArchivoLocal: null,
            urlPublicidadDrive: null,
            notasTecnicas: null,
            createdAt: '2026-12-12T10:00:00Z',
            updatedAt: '2026-12-12T10:00:00Z',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const onSelect = vi.fn();
    const onClose = vi.fn();
    const user = userEvent.setup();

    render(<ModeloPickerModal open onClose={onClose} onSelect={onSelect} />);

    const dialog = await screen.findByRole('dialog', { name: 'Buscar modelo' });
    await waitFor(() => {
      expect(within(dialog).getByText('Dragón Articulado 25cm')).toBeInTheDocument();
    });

    await user.type(within(dialog).getByPlaceholderText(/Buscar por nombre o categoría/i), 'dragon');
    expect(within(dialog).getByText('Dragón Articulado 25cm')).toBeInTheDocument();
    await user.clear(within(dialog).getByPlaceholderText(/Buscar por nombre o categoría/i));

    await user.click(within(dialog).getByRole('button', { name: 'Nuevo modelo' }));
    expect(screen.queryByRole('dialog', { name: 'Buscar modelo' })).not.toBeInTheDocument();

    const createDialog = await screen.findByRole('dialog', { name: 'Nuevo modelo' });
    await user.type(within(createDialog).getByLabelText(/Nombre del modelo/i), 'Mate Imperial Spiro');
    await user.click(within(createDialog).getByRole('button', { name: 'Guardar modelo' }));

    await waitFor(() => {
      expect(onSelect).toHaveBeenCalledWith(
        expect.objectContaining({ id: 12, nombre: 'Mate Imperial Spiro' }),
      );
    });
  });

  it('clears stale picker items when reopening fails', async () => {
    let failLoad = false;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('/api/v1/clientes')) {
        if (failLoad) {
          throw new Error('Failed to fetch');
        }
        return new Response(
          JSON.stringify([
            {
              id: 1,
              nombreCompleto: 'Ana Gómez',
              apodo: null,
              whatsapp: null,
              instagram: null,
              createdAt: '2026-12-01T10:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    const { rerender } = render(<ClientePickerModal open onClose={vi.fn()} onSelect={vi.fn()} />);
    expect(await screen.findByText('Ana Gómez')).toBeInTheDocument();

    failLoad = true;
    rerender(<ClientePickerModal open={false} onClose={vi.fn()} onSelect={vi.fn()} />);
    rerender(<ClientePickerModal open onClose={vi.fn()} onSelect={vi.fn()} />);

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('Ana Gómez')).not.toBeInTheDocument();
  });
});
