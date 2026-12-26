import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClientesView } from './ClientesView';
import { normalizeSearchText } from '../../shared/utils/formatters';
import type { ClienteResumen } from './types';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const SAMPLE_CLIENTES: ClienteResumen[] = [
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

function respondClientesPaginado(url: string, items: ClienteResumen[]) {
  const parsed = new URL(url, 'http://localhost');
  const page = Number(parsed.searchParams.get('page') ?? '0');
  const size = Number(parsed.searchParams.get('size') ?? '10');
  const nombre = normalizeSearchText(parsed.searchParams.get('nombre'));
  const wa = normalizeSearchText(parsed.searchParams.get('whatsapp'));
  const ig = normalizeSearchText(parsed.searchParams.get('instagram'));
  const canal = parsed.searchParams.get('canal') ?? '';
  const orden = parsed.searchParams.get('orden') ?? 'recientes';

  const filtered = items.filter((c) => {
    if (nombre && !normalizeSearchText(`${c.nombreCompleto ?? ''} ${c.apodo ?? ''}`).includes(nombre)) return false;
    if (wa && !normalizeSearchText(c.whatsapp).includes(wa)) return false;
    if (ig && !normalizeSearchText(c.instagram).includes(ig)) return false;
    const hasWa = Boolean(c.whatsapp);
    const hasIg = Boolean(c.instagram);
    if (canal === 'whatsapp' && !hasWa) return false;
    if (canal === 'instagram' && !hasIg) return false;
    if (canal === 'ambos' && !(hasWa && hasIg)) return false;
    if (canal === 'sin_contacto' && (hasWa || hasIg)) return false;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (orden === 'az') {
      return (a.nombreCompleto ?? a.apodo ?? '').localeCompare(b.nombreCompleto ?? b.apodo ?? '', 'es');
    }
    if (orden === 'za') {
      return (b.nombreCompleto ?? b.apodo ?? '').localeCompare(a.nombreCompleto ?? a.apodo ?? '', 'es');
    }
    return b.createdAt.localeCompare(a.createdAt);
  });

  const start = page * size;
  const content = sorted.slice(start, start + size);
  const totalElements = sorted.length;
  const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size);
  return jsonResponse({
    content,
    page,
    size,
    totalElements,
    totalPages,
    first: page === 0,
    last: page + 1 >= totalPages,
  });
}

describe('ClientesView', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts at full width without detail panel, filters by WhatsApp/Instagram/channel, and clears filters', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('/api/v1/clientes/paginado')) {
        return respondClientesPaginado(url, SAMPLE_CLIENTES);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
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
    await waitFor(() => {
      expect(screen.queryByText('Ana Gómez')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Mateo Ruiz')).toBeInTheDocument();
    expect(screen.getByText('Mostrando 1 de 1 clientes')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    expect(await screen.findByText('Mostrando 3 de 3 clientes')).toBeInTheDocument();

    // Filter by Instagram + channel yielding empty state
    await user.type(screen.getByLabelText('Instagram'), 'frida');
    await waitFor(() => {
      expect(screen.queryByText('Mateo Ruiz')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Frida')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Canal de contacto'), 'whatsapp');
    expect(await screen.findByText('No encontramos clientes')).toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: 'Limpiar filtros' })[0]);
    expect(await screen.findByText('Ana Gómez')).toBeInTheDocument();
  });

  it('expands detail panel on selection with KPIs and orders, and collapses on close', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('/api/v1/clientes/paginado')) {
        return respondClientesPaginado(url, SAMPLE_CLIENTES);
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
    const listState = [...SAMPLE_CLIENTES];
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.startsWith('/api/v1/clientes/paginado') && method === 'GET') {
        return respondClientesPaginado(url, listState);
      }
      if (url === '/api/v1/clientes' && method === 'POST') {
        const created = {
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
        };
        listState.unshift(created);
        return jsonResponse(created, 201);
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
    expect(within(dialog).getByLabelText('WhatsApp')).toHaveAttribute('maxlength', '30');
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
    const listState = [...SAMPLE_CLIENTES];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.startsWith('/api/v1/clientes/paginado') && method === 'GET') {
        return respondClientesPaginado(url, listState);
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
        const updated = {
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
        };
        listState[0] = updated;
        return jsonResponse(updated);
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
    let listState = [...SAMPLE_CLIENTES];
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.startsWith('/api/v1/clientes/paginado') && method === 'GET') {
        return respondClientesPaginado(url, listState);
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
        listState = listState.filter((c) => c.id !== 3);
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

  it('paginates clients by 10 via real backend pagination controls', async () => {
    const manyClients: ClienteResumen[] = Array.from({ length: 12 }, (_, idx) => ({
      id: idx + 1,
      nombreCompleto: `Cliente Pag ${String(idx + 1).padStart(2, '0')}`,
      apodo: null,
      whatsapp: null,
      instagram: null,
      createdAt: `2026-12-${String(12 - Math.floor(idx / 2)).padStart(2, '0')}T10:00:00Z`,
    }));

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('/api/v1/clientes/paginado')) {
        return respondClientesPaginado(url, manyClients);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const user = userEvent.setup();
    render(<ClientesView />);

    expect(await screen.findByText('Mostrando 1–10 de 12 clientes')).toBeInTheDocument();
    expect(screen.getByText('Página 1 de 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Siguiente' }));

    expect(await screen.findByText('Mostrando 11–12 de 12 clientes')).toBeInTheDocument();
    expect(screen.getByText('Página 2 de 2')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/clientes/paginado?page=1&size=10'),
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('opens full read-only order detail modal when clicking a pedido row in Historial de pedidos', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('/api/v1/clientes/paginado')) {
        return respondClientesPaginado(url, SAMPLE_CLIENTES);
      }
      if (url === '/api/v1/clientes/1') {
        return jsonResponse({
          id: 1,
          nombreCompleto: 'Ana Gómez',
          apodo: 'Anita',
          whatsapp: '+54 9 351 444-5555',
          instagram: '@anita.3d',
          notas: null,
          cantidadPedidos: 1,
          totalGastado: 20000,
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
        ]);
      }
      if (url === '/api/v1/pedidos/74') {
        return jsonResponse({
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
          notas: 'Color dorado seda',
          productos: [
            {
              id: 101,
              modeloId: 4,
              modeloNombre: 'Dragón Articulado',
              descripcionProducto: 'Dragón Articulado 25cm',
              cantidad: 2,
              precioUnitario: 10000,
              subtotal: 20000,
              rutaArchivoAjustado: null,
              estadoProducto: 'PENDIENTE_IMPRESION',
            },
          ],
          createdAt: '2026-12-10T10:00:00Z',
          updatedAt: '2026-12-10T10:00:00Z',
        });
      }
      if (url === '/api/v1/pedidos/74/pagos') {
        return jsonResponse([
          {
            id: 501,
            pedidoId: 74,
            tipo: 'SENA',
            monto: 10000,
            medioPago: 'TRANSFERENCIA',
            fechaPago: '2026-12-10',
            observacion: 'Transferencia inicial',
            pedidoMontoPagado: 10000,
            pedidoSaldoPendiente: 10000,
            pedidoMedioPago: 'TRANSFERENCIA',
            pedidoFechaSaldado: null,
            createdAt: '2026-12-10T10:00:00Z',
          },
        ]);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const user = userEvent.setup();
    render(<ClientesView />);

    await screen.findByText('Ana Gómez');
    await user.click(screen.getByText('Ana Gómez'));

    const detail = screen.getByLabelText('Detalle del cliente seleccionado');
    const orderCell = await within(detail).findByText('#74');
    await user.click(orderCell.closest('tr') as HTMLElement);

    const dialog = await screen.findByRole('dialog', { name: 'Pedido #74' });
    expect(await within(dialog).findByText('Dragón Articulado 25cm')).toBeInTheDocument();
    expect(within(dialog).getByText('Modelo: Dragón Articulado')).toBeInTheDocument();
    expect(within(dialog).getByText(/Cant\.: 2/)).toBeInTheDocument();
    expect(within(dialog).getByText('Color dorado seda')).toBeInTheDocument();
    expect(within(dialog).getByText(/Seña —/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/pedidos/74', expect.anything());
    expect(fetchMock).toHaveBeenCalledWith('/api/v1/pedidos/74/pagos', expect.anything());

    await user.click(within(dialog).getByText('Cerrar'));
    expect(screen.queryByRole('dialog', { name: 'Pedido #74' })).not.toBeInTheDocument();
  });

  it('finds clients with accents when searching without diacritics', async () => {
    const tiaClients: ClienteResumen[] = [
      {
        id: 20,
        nombreCompleto: 'Tía Sandra',
        apodo: 'Tía',
        whatsapp: null,
        instagram: null,
        createdAt: '2026-12-10T10:00:00Z',
      },
      ...SAMPLE_CLIENTES,
    ];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('/api/v1/clientes/paginado')) {
        return respondClientesPaginado(url, tiaClients);
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const user = userEvent.setup();
    render(<ClientesView />);

    expect(await screen.findByText('Tía Sandra')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Filtros' }));
    await user.type(screen.getByLabelText('Nombre o apodo'), 'tia');

    await waitFor(() => {
      expect(screen.getByText('Tía Sandra')).toBeInTheDocument();
      expect(screen.queryByText('Mateo Ruiz')).not.toBeInTheDocument();
    });
  });

  it('aborts opening edit modal with error toast when fetching client details fails, preventing notas wipe', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('/api/v1/clientes/paginado')) {
        return respondClientesPaginado(url, SAMPLE_CLIENTES);
      }
      if (url === '/api/v1/clientes/1') {
        return new Response(
          JSON.stringify({ status: 500, code: 'INTERNAL_ERROR', message: 'Error temporal en BD' }),
          { status: 500, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const user = userEvent.setup();
    render(<ClientesView />);

    await screen.findByText('Ana Gómez');
    const anaRow = screen.getByText('Ana Gómez').closest('tr') as HTMLElement;
    await user.click(within(anaRow).getByRole('button', { name: 'Editar' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Error temporal en BD/i);
    });
    expect(screen.queryByRole('dialog', { name: 'Editar cliente' })).not.toBeInTheDocument();
  });

  it('resets page to 0 when creating a client from page 2 and keeps detail split panel open', async () => {
    const manyClients: ClienteResumen[] = Array.from({ length: 12 }, (_, idx) => ({
      id: idx + 1,
      nombreCompleto: `Cliente ${idx + 1}`,
      apodo: null,
      whatsapp: null,
      instagram: null,
      createdAt: `2026-12-${String(20 - idx).padStart(2, '0')}T10:00:00Z`,
    }));

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url.startsWith('/api/v1/clientes/paginado') && method === 'GET') {
        return respondClientesPaginado(url, manyClients);
      }
      if (url === '/api/v1/clientes' && method === 'POST') {
        const created = {
          id: 99,
          nombreCompleto: 'Nuevo Cliente P0',
          apodo: null,
          whatsapp: null,
          instagram: null,
          notas: null,
          cantidadPedidos: 0,
          totalGastado: 0,
          createdAt: '2026-12-25T10:00:00Z',
          updatedAt: '2026-12-25T10:00:00Z',
        };
        manyClients.unshift(created);
        return jsonResponse(created, 201);
      }
      if (url === '/api/v1/clientes/99' && method === 'GET') {
        return jsonResponse({
          id: 99,
          nombreCompleto: 'Nuevo Cliente P0',
          apodo: null,
          whatsapp: null,
          instagram: null,
          notas: null,
          cantidadPedidos: 0,
          totalGastado: 0,
          createdAt: '2026-12-25T10:00:00Z',
          updatedAt: '2026-12-25T10:00:00Z',
        });
      }
      if (url === '/api/v1/pedidos?clienteId=99' && method === 'GET') {
        return jsonResponse([]);
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    const user = userEvent.setup();
    const { container } = render(<ClientesView />);

    await screen.findByText('Cliente 1');
    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    await screen.findByText('Cliente 11');

    await user.click(screen.getByRole('button', { name: /Nuevo cliente/i }));
    const dialog = await screen.findByRole('dialog', { name: 'Nuevo cliente' });
    await user.type(within(dialog).getByLabelText(/Nombre completo/i), 'Nuevo Cliente P0');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar cliente' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringMatching(/^\/api\/v1\/clientes\/paginado\?page=0/),
        expect.anything(),
      );
    });
    expect(container.querySelector('.spiro-workspace-grid--split')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Nuevo Cliente P0' })).toBeInTheDocument();
  });
});
