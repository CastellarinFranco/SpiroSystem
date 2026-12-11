import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClientesView } from './ClientesView';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const SAMPLE_CLIENTES = [
  {
    id: 1,
    nombreCompleto: 'Ana Gómez',
    apodo: 'Anita',
    whatsapp: '+54 9 351 444-5555',
    instagram: '@anita.3d',
    createdAt: '2026-12-10T10:00:00Z',
  },
  {
    id: 2,
    nombreCompleto: null,
    apodo: 'Frida',
    whatsapp: null,
    instagram: '@frida.prints',
    createdAt: '2026-12-09T10:00:00Z',
  },
  {
    id: 3,
    nombreCompleto: 'Mateo Ruiz',
    apodo: null,
    whatsapp: '351 612-9080',
    instagram: null,
    createdAt: '2026-12-08T10:00:00Z',
  },
];

describe('ClientesView', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts at full width without detail panel, filters by WhatsApp/Instagram/channel, and clears filters', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse(SAMPLE_CLIENTES));
    const user = userEvent.setup();

    const { container } = render(<ClientesView />);

    expect(await screen.findByText('Ana Gómez')).toBeInTheDocument();
    expect(screen.getByText('Frida')).toBeInTheDocument();
    expect(screen.getByText('Mateo Ruiz')).toBeInTheDocument();
    expect(screen.getByText('Mostrando 3 de 3 clientes')).toBeInTheDocument();

    // Detail starts closed (full-width workspace)
    expect(container.querySelector('.spiro-workspace-grid--split')).not.toBeInTheDocument();

    // Filter by WhatsApp
    await user.type(screen.getByLabelText('WhatsApp'), '612');
    expect(screen.getByText('Mateo Ruiz')).toBeInTheDocument();
    expect(screen.queryByText('Ana Gómez')).not.toBeInTheDocument();
    expect(screen.getByText('Mostrando 1 de 3 clientes')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(screen.getByText('Mostrando 3 de 3 clientes')).toBeInTheDocument();

    // Filter by Instagram + channel yielding empty state
    await user.type(screen.getByLabelText('Instagram'), 'frida');
    expect(screen.getByText('Frida')).toBeInTheDocument();
    expect(screen.queryByText('Mateo Ruiz')).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Canal de contacto'), 'whatsapp');
    expect(screen.getByText('No encontramos clientes')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Limpiar filtros' })[0]);
    expect(screen.getByText('Ana Gómez')).toBeInTheDocument();
  });

  it('expands detail panel on selection with KPIs and orders, and collapses on close', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/clientes') {
        return jsonResponse(SAMPLE_CLIENTES);
      }
      if (url === '/api/v1/clientes/1') {
        return jsonResponse({
          id: 1,
          nombreCompleto: 'Ana Gómez',
          apodo: 'Anita',
          whatsapp: '+54 9 351 444-5555',
          instagram: '@anita.3d',
          notas: 'Retira en persona por zona norte.',
          cantidadPedidos: 4,
          totalGastado: 57500,
          createdAt: '2026-12-10T10:00:00Z',
          updatedAt: '2026-12-10T10:00:00Z',
        });
      }
      if (url === '/api/v1/pedidos?clienteId=1') {
        return jsonResponse([
          {
            id: 74,
            numeroPedido: 74,
            clienteId: 1,
            clienteDisplay: 'Ana Gómez',
            fechaSolicitado: '2026-12-10',
            fechaEstimada: '2026-12-24',
            montoSena: 10000,
            montoPagado: 10000,
            montoTotal: 20000,
            saldoPendiente: 10000,
            medioPago: 'TRANSFERENCIA',
            estado: 'PENDIENTE_IMPRESION',
            tieneExcepcion: false,
            cantidadProductos: 1,
          },
          {
            id: 71,
            numeroPedido: 71,
            clienteId: 1,
            clienteDisplay: 'Ana Gómez',
            fechaSolicitado: '2026-12-08',
            fechaEstimada: null,
            montoSena: 0,
            montoPagado: 0,
            montoTotal: null,
            saldoPendiente: null,
            medioPago: null,
            estado: 'SOLICITADO',
            tieneExcepcion: false,
            cantidadProductos: 1,
          },
        ]);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const user = userEvent.setup();
    const { container } = render(<ClientesView />);

    await screen.findByText('Ana Gómez');
    await user.click(screen.getByText('Ana Gómez'));

    expect(container.querySelector('.spiro-workspace-grid--split')).toBeInTheDocument();
    const detail = screen.getByLabelText('Detalle del cliente seleccionado');
    expect(await within(detail).findByText(/Retira en persona por zona norte\./)).toBeInTheDocument();
    expect(within(detail).getByText('#74')).toBeInTheDocument();
    expect(within(detail).getByText('Pendiente de impresión')).toBeInTheDocument();
    expect(within(detail).getByText('A cotizar')).toBeInTheDocument();

    expect(fetchMock).toHaveBeenCalledWith('/api/v1/clientes/1', expect.anything());
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/pedidos?clienteId=1', expect.anything());

    await user.click(within(detail).getByRole('button', { name: 'Cerrar detalle' }));
    expect(container.querySelector('.spiro-workspace-grid--split')).not.toBeInTheDocument();
  });

  it('creates a nickname-only client via modal without DNI or email fields and handles Cancel/Save', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url === '/api/v1/clientes' && method === 'GET') {
        return jsonResponse(SAMPLE_CLIENTES);
      }
      if (url === '/api/v1/clientes' && method === 'POST') {
        return jsonResponse(
          {
            id: 4,
            nombreCompleto: null,
            apodo: 'Mauri',
            whatsapp: null,
            instagram: '@mauri3d',
            notas: null,
            cantidadPedidos: 0,
            totalGastado: 0,
            createdAt: '2026-12-11T15:00:00Z',
            updatedAt: '2026-12-11T15:00:00Z',
          },
          201,
        );
      }
      if (url === '/api/v1/clientes/4') {
        return jsonResponse({
          id: 4,
          nombreCompleto: null,
          apodo: 'Mauri',
          whatsapp: null,
          instagram: '@mauri3d',
          notas: null,
          cantidadPedidos: 0,
          totalGastado: 0,
          createdAt: '2026-12-11T15:00:00Z',
          updatedAt: '2026-12-11T15:00:00Z',
        });
      }
      if (url === '/api/v1/pedidos?clienteId=4') {
        return jsonResponse([]);
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<ClientesView />);

    await screen.findByText('Ana Gómez');
    await user.click(screen.getByRole('button', { name: /Nuevo cliente/i }));

    const dialog = screen.getByRole('dialog', { name: 'Nuevo cliente' });
    expect(within(dialog).queryByLabelText(/dni/i)).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText(/correo|email/i)).not.toBeInTheDocument();

    // Validation when empty
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cliente' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent(/nombre completo o un apodo/i);

    await user.type(within(dialog).getByLabelText('Apodo'), 'Mauri');
    await user.type(within(dialog).getByLabelText('Instagram'), '@mauri3d');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cliente' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getAllByText('Mauri').length).toBeGreaterThanOrEqual(1);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/clientes',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          nombreCompleto: null,
          apodo: 'Mauri',
          whatsapp: null,
          instagram: '@mauri3d',
          notas: null,
        }),
      }),
    );
  });

  it('discards edit modal draft on Cancel, keeps entered values on 409 conflict without raw HTTP codes, and saves edits on Guardar cambios', async () => {
    let putCalls = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url === '/api/v1/clientes' && method === 'GET') {
        return jsonResponse(SAMPLE_CLIENTES);
      }
      if (url === '/api/v1/clientes/1' && method === 'GET') {
        return jsonResponse({
          id: 1,
          nombreCompleto: 'Ana Gómez',
          apodo: 'Anita',
          whatsapp: '+54 9 351 444-5555',
          instagram: '@anita.3d',
          notas: 'Original',
          cantidadPedidos: 1,
          totalGastado: 20000,
          createdAt: '2026-12-10T10:00:00Z',
          updatedAt: '2026-12-10T10:00:00Z',
        });
      }
      if (url === '/api/v1/pedidos?clienteId=1') {
        return jsonResponse([]);
      }
      if (url === '/api/v1/clientes/1' && method === 'PUT') {
        putCalls++;
        if (putCalls === 1) {
          return jsonResponse(
            {
              status: 409,
              code: 'CONFLICT',
              message: 'Ya existe un cliente activo con ese WhatsApp',
            },
            409,
          );
        }
        return jsonResponse({
          id: 1,
          nombreCompleto: 'Ana Maria Gómez',
          apodo: 'Anita',
          whatsapp: '+54 9 351 444-9999',
          instagram: '@anita.3d',
          notas: 'Original',
          cantidadPedidos: 1,
          totalGastado: 20000,
          createdAt: '2026-12-10T10:00:00Z',
          updatedAt: '2026-12-11T18:00:00Z',
        });
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<ClientesView />);

    await screen.findByText('Ana Gómez');
    const anaRow = screen.getByText('Ana Gómez').closest('tr') as HTMLElement;
    await user.click(within(anaRow).getByRole('button', { name: 'Editar' }));

    let dialog = await screen.findByRole('dialog', { name: 'Editar cliente' });
    const nombreInput = within(dialog).getByLabelText('Nombre completo') as HTMLInputElement;
    await user.clear(nombreInput);
    await user.type(nombreInput, 'Cambio descartado');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(putCalls).toBe(0);
    expect(screen.getByText('Ana Gómez')).toBeInTheDocument();

    // Open again, trigger 409, then fix and save
    await user.click(within(anaRow).getByRole('button', { name: 'Editar' }));
    dialog = await screen.findByRole('dialog', { name: 'Editar cliente' });
    const nombreInput2 = within(dialog).getByLabelText('Nombre completo') as HTMLInputElement;
    const waInput = within(dialog).getByLabelText('WhatsApp') as HTMLInputElement;
    await user.clear(nombreInput2);
    await user.type(nombreInput2, 'Ana Maria Gómez');
    await user.clear(waInput);
    await user.type(waInput, '351 612-9080');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Ya existe un cliente activo con ese WhatsApp');
    expect(alert.textContent).not.toMatch(/409|Conflicto \(409\)/i);
    expect(nombreInput2.value).toBe('Ana Maria Gómez');

    await user.clear(waInput);
    await user.type(waInput, '+54 9 351 444-9999');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cambios' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Ana Maria Gómez')).toBeInTheDocument();
  });

  it('handles 409 delete conflict inside confirmation modal and deletes cleanly on 204', async () => {
    let deleteCount = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url === '/api/v1/clientes' && method === 'GET') {
        return jsonResponse(SAMPLE_CLIENTES);
      }
      if (url === '/api/v1/clientes/1' && method === 'DELETE') {
        deleteCount++;
        return jsonResponse(
          {
            status: 409,
            code: 'CONFLICT',
            message: 'No se puede eliminar el cliente porque tiene pedidos activos en curso',
          },
          409,
        );
      }
      if (url === '/api/v1/clientes/3' && method === 'DELETE') {
        deleteCount++;
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<ClientesView />);

    await screen.findByText('Ana Gómez');
    const anaRow = screen.getByText('Ana Gómez').closest('tr') as HTMLElement;
    await user.click(within(anaRow).getByRole('button', { name: 'Eliminar' }));

    const confirmAna = screen.getByRole('dialog', { name: '¿Eliminar a Ana Gómez?' });
    expect(confirmAna.textContent).not.toMatch(/baja l[oó]gica/i);
    await user.click(within(confirmAna).getByRole('button', { name: 'Eliminar' }));

    expect(await within(confirmAna).findByRole('alert')).toHaveTextContent(
      'No se puede eliminar el cliente porque tiene pedidos activos en curso',
    );
    expect(screen.getByText('Ana Gómez')).toBeInTheDocument();

    await user.click(within(confirmAna).getByRole('button', { name: 'Cancelar' }));

    const mateoRow = screen.getByText('Mateo Ruiz').closest('tr') as HTMLElement;
    await user.click(within(mateoRow).getByRole('button', { name: 'Eliminar' }));
    const confirmMateo = screen.getByRole('dialog', { name: '¿Eliminar a Mateo Ruiz?' });
    await user.click(within(confirmMateo).getByRole('button', { name: 'Eliminar' }));

    await waitFor(() => {
      expect(screen.queryByText('Mateo Ruiz')).not.toBeInTheDocument();
    });
    expect(deleteCount).toBe(2);
  });
});
