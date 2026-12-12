import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PagoPedido, PedidoDetalle, PedidoResumen } from './types';
import { normalizeSearchText } from '../../shared/utils/formatters';
import { PedidosView } from './PedidosView';

function respondPedidosListOrCounters(
  url: string,
  details: Record<number, PedidoDetalle>,
): Response | null {
  if (url === '/api/v1/pedidos/contadores') {
    const all = Object.values(details);
    return new Response(
      JSON.stringify({
        todos: all.length,
        enConsulta: all.filter((d) => d.estado === 'SOLICITADO').length,
        porImprimir: all.filter((d) => d.estado === 'PENDIENTE_IMPRESION').length,
        saldoPendiente: all.filter(
          (d) => d.estado !== 'CANCELADO' && (d.montoTotal === null || d.montoPagado < d.montoTotal),
        ).length,
        entregasSemana: 0,
        atrasados: 0,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }
  if (url.startsWith('/api/v1/pedidos/paginado')) {
    const parsed = new URL(url, 'http://localhost');
    const page = Number(parsed.searchParams.get('page') ?? '0');
    const size = Number(parsed.searchParams.get('size') ?? '10');
    const filtro = parsed.searchParams.get('filtro') ?? '';
    const estado = parsed.searchParams.get('estado') ?? '';
    const q = normalizeSearchText(parsed.searchParams.get('q'));
    const saldo = parsed.searchParams.get('saldo') ?? '';
    const medioPago = parsed.searchParams.get('medioPago') ?? '';

    const all = Object.values(details).sort((a, b) => b.numeroPedido - a.numeroPedido);
    const filtered = all.filter((d) => {
      if (estado && d.estado !== estado) return false;
      if (filtro === 'EN_CONSULTA' && d.estado !== 'SOLICITADO') return false;
      if (filtro === 'POR_IMPRIMIR' && d.estado !== 'PENDIENTE_IMPRESION') return false;
      if (
        filtro === 'SALDO_PENDIENTE' &&
        (d.estado === 'CANCELADO' || (d.montoTotal !== null && d.montoPagado >= d.montoTotal))
      ) {
        return false;
      }
      if (saldo === 'con_saldo' && d.montoTotal !== null && d.montoPagado >= d.montoTotal) return false;
      if (saldo === 'saldado' && (d.montoTotal === null || d.montoPagado < d.montoTotal)) return false;
      if (medioPago && d.medioPago !== medioPago) return false;
      if (
        q &&
        !normalizeSearchText(
          `${d.numeroPedido} ${d.clienteDisplay} ${d.productos.map((p) => p.descripcionProducto).join(' ')}`,
        ).includes(q)
      ) {
        return false;
      }
      return true;
    });

    const start = page * size;
    const content = filtered.slice(start, start + size).map(makeResumen);
    const totalElements = filtered.length;
    const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / size);
    return new Response(
      JSON.stringify({
        content,
        page,
        size,
        totalElements,
        totalPages,
        first: page === 0,
        last: page + 1 >= totalPages,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  }
  return null;
}

function makeResumen(detail: PedidoDetalle): PedidoResumen {
  return {
    id: detail.id,
    numeroPedido: detail.numeroPedido,
    clienteId: detail.clienteId,
    clienteDisplay: detail.clienteDisplay,
    fechaSolicitado: detail.fechaSolicitado,
    fechaEstimada: detail.fechaEstimada,
    montoSena: detail.montoSena,
    montoPagado: detail.montoPagado,
    montoTotal: detail.montoTotal,
    saldoPendiente: detail.saldoPendiente,
    medioPago: detail.medioPago,
    estado: detail.estado,
    tieneExcepcion: detail.excepcionSena || detail.excepcionPlazo || detail.excepcionEntrega,
    cantidadProductos: detail.productos.length,
  };
}

function createPedidosFixture() {
  const details: Record<number, PedidoDetalle> = {
    74: {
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
      notas: 'Dorado brillante',
      productos: [
        {
          id: 101,
          modeloId: 4,
          modeloNombre: 'Dragón Articulado',
          descripcionProducto: 'Dragón Articulado 25cm',
          cantidad: 1,
          precioUnitario: 20000,
          subtotal: 20000,
          rutaArchivoAjustado: null,
          estadoProducto: 'PENDIENTE_IMPRESION',
        },
      ],
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    },
    75: {
      id: 75,
      numeroPedido: 75,
      clienteId: 2,
      clienteDisplay: 'Carlos Ruiz',
      fechaSolicitado: '2026-12-11',
      fechaSenado: null,
      fechaEstimada: null,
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
      productos: [
        {
          id: 102,
          modeloId: null,
          modeloNombre: null,
          descripcionProducto: 'Soporte Auriculares',
          cantidad: 1,
          precioUnitario: 15000,
          subtotal: 15000,
          rutaArchivoAjustado: null,
          estadoProducto: 'SOLICITADO',
        },
      ],
      createdAt: '2026-12-11T10:00:00Z',
      updatedAt: '2026-12-11T10:00:00Z',
    },
    73: {
      id: 73,
      numeroPedido: 73,
      clienteId: 3,
      clienteDisplay: 'Valentina Torres',
      fechaSolicitado: '2026-12-01',
      fechaSenado: '2026-12-01',
      fechaEstimada: '2026-12-15',
      fechaSaldado: '2026-12-11',
      fechaEntregado: null,
      montoSena: 12000,
      montoPagado: 24000,
      montoTotal: 24000,
      saldoPendiente: 0,
      medioPago: 'MIXTO',
      estado: 'REALIZADO',
      excepcionSena: false,
      excepcionPlazo: false,
      excepcionEntrega: false,
      notasExcepcion: null,
      notas: null,
      productos: [
        {
          id: 103,
          modeloId: 5,
          modeloNombre: 'Mate Imperial',
          descripcionProducto: 'Mate Imperial',
          cantidad: 2,
          precioUnitario: 12000,
          subtotal: 24000,
          rutaArchivoAjustado: null,
          estadoProducto: 'REALIZADO',
        },
      ],
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-11T10:00:00Z',
    },
  };

  const pagosByPedido: Record<number, PagoPedido[]> = {
    74: [
      {
        id: 1,
        pedidoId: 74,
        tipo: 'SENA',
        monto: 10000,
        medioPago: 'TRANSFERENCIA',
        fechaPago: '2026-12-10',
        observacion: 'Seña inicial',
        pedidoMontoPagado: 10000,
        pedidoSaldoPendiente: 10000,
        pedidoMedioPago: 'TRANSFERENCIA',
        pedidoFechaSaldado: null,
        createdAt: '2026-12-10T10:00:00Z',
      },
    ],
    75: [],
    73: [
      {
        id: 2,
        pedidoId: 73,
        tipo: 'SENA',
        monto: 12000,
        medioPago: 'EFECTIVO',
        fechaPago: '2026-12-01',
        observacion: null,
        pedidoMontoPagado: 12000,
        pedidoSaldoPendiente: 12000,
        pedidoMedioPago: 'EFECTIVO',
        pedidoFechaSaldado: null,
        createdAt: '2026-12-01T10:00:00Z',
      },
      {
        id: 3,
        pedidoId: 73,
        tipo: 'SALDO',
        monto: 12000,
        medioPago: 'TRANSFERENCIA',
        fechaPago: '2026-12-11',
        observacion: null,
        pedidoMontoPagado: 24000,
        pedidoSaldoPendiente: 0,
        pedidoMedioPago: 'MIXTO',
        pedidoFechaSaldado: '2026-12-11',
        createdAt: '2026-12-11T10:00:00Z',
      },
    ],
  };

  return { details, pagosByPedido };
}

describe('PedidosView', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts at full width, filters with quick-view pills, opens and closes symmetric detail panel', async () => {
    const { details, pagosByPedido } = createPedidosFixture();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      const pagedOrCounts = respondPedidosListOrCounters(url, details);
      if (pagedOrCounts) {
        return pagedOrCounts;
      }
      if (url === '/api/v1/pedidos/74') {
        return new Response(JSON.stringify(details[74]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/74/pagos') {
        return new Response(JSON.stringify(pagosByPedido[74]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const user = userEvent.setup();
    render(<PedidosView />);

    await waitFor(() => {
      expect(screen.getByText('Ana Gómez')).toBeInTheDocument();
    });

    const workspace = screen.getByTestId('pedidos-workspace');
    expect(workspace).not.toHaveClass('spiro-workspace-grid--split');

    // Columns include Seña and Total separately
    expect(screen.getByRole('columnheader', { name: 'Seña' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Total' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Con saldo pendiente/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/paginado?page=0&size=10&filtro=SALDO_PENDIENTE',
        expect.objectContaining({ method: 'GET' }),
      );
    });
    expect(screen.queryByText('Valentina Torres')).not.toBeInTheDocument();

    // Open detail via row button Ver
    const anaRow = screen.getByText('Ana Gómez').closest('tr') as HTMLElement;
    await user.click(within(anaRow).getByRole('button', { name: 'Ver' }));

    await waitFor(() => {
      expect(workspace).toHaveClass('spiro-workspace-grid--split');
    });
    expect(screen.getByRole('heading', { name: 'Pedido #74' })).toBeInTheDocument();
    expect(screen.getByText('Dragón Articulado 25cm')).toBeInTheDocument();
    expect(screen.getByText(/Seña ·/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cerrar detalle' }));
    expect(workspace).not.toHaveClass('spiro-workspace-grid--split');
  });

  it('creates an order on dedicated PedidoFormView with auto-derived state, deposit cap, inline client, and 422 exception chain', async () => {
    const { details, pagosByPedido } = createPedidosFixture();
    let createAttempt = 0;

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        const pagedOrCounts = respondPedidosListOrCounters(url, details);
        if (pagedOrCounts) {
          return pagedOrCounts;
        }
      }
      if (url === '/api/v1/clientes' && method === 'GET') {
        return new Response(
          JSON.stringify([
            {
              id: 1,
              nombreCompleto: 'Ana Gómez',
              apodo: 'Anita',
              whatsapp: null,
              instagram: null,
              createdAt: '2026-12-01T10:00:00Z',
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
            whatsapp: null,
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
      if (url === '/api/v1/pedidos' && method === 'POST') {
        createAttempt += 1;
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        if (!body.excepcionSena) {
          return new Response(
            JSON.stringify({
              status: 422,
              code: 'RN-PE-03',
              message: 'La seña es menor al 50% sugerido.',
              confirmationField: 'excepcionSena',
              requiresExceptionConfirmation: true,
            }),
            { status: 422, headers: { 'Content-Type': 'application/json' } },
          );
        }
        const created: PedidoDetalle = {
          id: 76,
          numeroPedido: 76,
          clienteId: 9,
          clienteDisplay: 'Sofía Méndez',
          fechaSolicitado: '2026-12-12',
          fechaSenado: '2026-12-12',
          fechaEstimada: '2026-12-26',
          fechaSaldado: null,
          fechaEntregado: null,
          montoSena: 4000,
          montoPagado: 4000,
          montoTotal: 12000,
          saldoPendiente: 8000,
          medioPago: 'EFECTIVO',
          estado: 'PENDIENTE_IMPRESION',
          excepcionSena: true,
          excepcionPlazo: false,
          excepcionEntrega: false,
          notasExcepcion: 'Conocida',
          notas: null,
          productos: [
            {
              id: 201,
              modeloId: null,
              modeloNombre: null,
              descripcionProducto: 'Maceta Geométrica',
              cantidad: 2,
              precioUnitario: 6000,
              subtotal: 12000,
              rutaArchivoAjustado: null,
              estadoProducto: 'PENDIENTE_IMPRESION',
            },
          ],
          createdAt: '2026-12-12T10:00:00Z',
          updatedAt: '2026-12-12T10:00:00Z',
        };
        details[76] = created;
        pagosByPedido[76] = [];
        return new Response(JSON.stringify(created), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/76') {
        return new Response(JSON.stringify(details[76]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/76/pagos') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<PedidosView />);

    await waitFor(() => {
      expect(screen.getByText('Ana Gómez')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Nuevo pedido/i }));
    expect(screen.getByRole('heading', { name: 'Nuevo pedido' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Volver a pedidos/i })).toBeInTheDocument();

    // Neither checkbox checked by default -> Estado automático: Solicitado
    const abonoSenaChk = screen.getByLabelText(/Abonó seña/i) as HTMLInputElement;
    const abonoTotalChk = screen.getByLabelText(/Abonó total/i) as HTMLInputElement;
    expect(abonoSenaChk.checked).toBe(false);
    expect(abonoTotalChk.checked).toBe(false);
    expect(screen.getByText(/Sin pago inicial: queda en Solicitado/i)).toBeInTheDocument();

    // Create client inline
    await user.click(screen.getByRole('button', { name: '+ Nuevo cliente' }));
    const clientModal = await screen.findByRole('dialog', { name: 'Nuevo cliente' });
    await user.type(within(clientModal).getByLabelText('Nombre completo'), 'Sofía Méndez');
    await user.click(within(clientModal).getByRole('button', { name: 'Guardar cliente' }));
    await waitFor(() => {
      expect(screen.getByText('Sofía Méndez')).toBeInTheDocument();
    });

    // Enter product with explicit Cantidad and Precio unitario
    await user.type(screen.getByLabelText(/Producto \/ descripción/i), 'Maceta Geométrica');
    const qtyInput = screen.getByLabelText(/Cantidad/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, '2');
    await user.type(screen.getByLabelText('Precio unitario ($)'), '6000');

    expect(screen.getByTestId('pedido-total-estimado')).toHaveTextContent('$ 12.000,00');
    expect(screen.getByTestId('pedido-sena-sugerida')).toHaveTextContent('$ 6.000,00');

    // Check Abonó seña and verify seña > total is blocked
    await user.click(abonoSenaChk);
    expect(screen.getByText(/Abonó seña: pasa automáticamente a Pendiente de impresión/i)).toBeInTheDocument();
    const senaInput = screen.getByLabelText(/Seña abonada/i);
    await user.type(senaInput, '15000');
    expect(screen.getByText(/La seña no puede superar el total del pedido/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Guardar pedido' }));
    expect(createAttempt).toBe(0);

    // Fix deposit below 50% -> triggers 422 confirmation modal -> resubmits with excepcionSena: true
    await user.clear(senaInput);
    await user.type(senaInput, '4000');
    await user.click(screen.getByRole('button', { name: 'Guardar pedido' }));

    const excDialog = await screen.findByRole('dialog', { name: 'Confirmar excepción' });
    await user.type(within(excDialog).getByLabelText(/Motivo/i), 'Conocida');
    await user.click(within(excDialog).getByRole('button', { name: /Confirmar/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Pedido #76' })).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/pedidos',
      expect.objectContaining({
        method: 'POST',
        body: expect.stringContaining('"excepcionSena":true'),
      }),
    );
  });

  it('prevents cancelling a REALIZADO order in Cambiar estado and supports independent Entregado checkbox with exception', async () => {
    const { details, pagosByPedido } = createPedidosFixture();

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        const pagedOrCounts = respondPedidosListOrCounters(url, details);
        if (pagedOrCounts) {
          return pagedOrCounts;
        }
      }
      if (url === '/api/v1/pedidos/73' && method === 'GET') {
        return new Response(JSON.stringify(details[73]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/74' && method === 'GET') {
        return new Response(JSON.stringify(details[74]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/74/entregar' && method === 'PATCH') {
        const body = JSON.parse(String(init?.body)) as { excepcionEntrega?: boolean; notasExcepcion?: string };
        details[74] = {
          ...details[74],
          estado: 'ENTREGADO',
          fechaEntregado: '2026-12-12',
          excepcionEntrega: Boolean(body.excepcionEntrega),
          notasExcepcion: body.notasExcepcion ?? null,
        };
        return new Response(JSON.stringify(details[74]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/75' && method === 'GET') {
        return new Response(JSON.stringify(details[75]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/75/cancelar' && method === 'PATCH') {
        details[75] = { ...details[75], estado: 'CANCELADO' };
        return new Response(JSON.stringify(details[75]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/75/pagos' && method === 'GET') {
        return new Response(JSON.stringify(pagosByPedido[75]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<PedidosView />);

    await waitFor(() => {
      expect(screen.getByText('Valentina Torres')).toBeInTheDocument();
    });

    // REALIZADO order (#73): Cambiar estado shows header in modal-head and MUST NOT show Cancelar pedido or Entregado
    const valRow = screen.getByText('Valentina Torres').closest('tr') as HTMLElement;
    await user.click(within(valRow).getByRole('button', { name: 'Cambiar estado' }));

    const ceDialog = await screen.findByRole('dialog', { name: /Cambiar estado — Pedido #73/i });
    expect(within(ceDialog).getByText('Valentina Torres')).toBeInTheDocument();
    expect(within(ceDialog).getByRole('button', { name: /Volver a Pendiente de impresión/i })).toBeInTheDocument();
    expect(within(ceDialog).queryByRole('button', { name: /Cancelar pedido/i })).not.toBeInTheDocument();
    expect(within(ceDialog).queryByRole('button', { name: /^Entregado/i })).not.toBeInTheDocument();
    await user.click(within(ceDialog).getAllByRole('button', { name: 'Cerrar' })[0]);

    // SOLICITADO order (#75): CAN be cancelled
    const carlosRow = screen.getByText('Carlos Ruiz').closest('tr') as HTMLElement;
    await user.click(within(carlosRow).getByRole('button', { name: 'Cambiar estado' }));
    const ceCarlos = await screen.findByRole('dialog', { name: /Cambiar estado — Pedido #75/i });
    await user.click(within(ceCarlos).getByRole('button', { name: /Cancelar pedido/i }));
    await user.click(within(ceCarlos).getByRole('button', { name: /Sí, cancelar pedido/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/75/cancelar',
        expect.objectContaining({ method: 'PATCH' }),
      );
    });

    // Independent Entregado checkbox on order #74 (has pending balance) opens popup with warning + reason
    const anaRow = screen.getByText('Ana Gómez').closest('tr') as HTMLElement;
    const entregarChk = within(anaRow).getByRole('checkbox', { name: /Marcar pedido #74 como entregado/i });
    await user.click(entregarChk);

    const entDialog = await screen.findByRole('dialog', { name: /Entregar y finalizar — Pedido #74/i });
    expect(within(entDialog).getByText(/saldo pendiente/i)).toBeInTheDocument();
    expect(within(entDialog).getByText(/¿Seguro que querés dar por finalizado y entregado/i)).toBeInTheDocument();
    await user.type(within(entDialog).getByLabelText(/Motivo de la excepción/i), 'Familiar paga al retirar');
    await user.click(within(entDialog).getByRole('button', { name: /Sí, finalizar con excepción/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/74/entregar',
        expect.objectContaining({
          method: 'PATCH',
          body: expect.stringContaining('"excepcionEntrega":true'),
        }),
      );
    });
  });

  it('registers and voids payments, promotes Solicitado on SENA, blocks overpayment, and deletes logically', async () => {
    const { details, pagosByPedido } = createPedidosFixture();

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        const pagedOrCounts = respondPedidosListOrCounters(url, details);
        if (pagedOrCounts) {
          return pagedOrCounts;
        }
      }
      if (url === '/api/v1/pedidos/75' && method === 'GET') {
        return new Response(JSON.stringify(details[75]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/75/pagos' && method === 'GET') {
        return new Response(JSON.stringify(pagosByPedido[75]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/75/pagos' && method === 'POST') {
        const pago: PagoPedido = {
          id: 99,
          pedidoId: 75,
          tipo: 'SENA',
          monto: 8000,
          medioPago: 'TRANSFERENCIA',
          fechaPago: '2026-12-12',
          observacion: null,
          pedidoMontoPagado: 8000,
          pedidoSaldoPendiente: 7000,
          pedidoMedioPago: 'TRANSFERENCIA',
          pedidoFechaSaldado: null,
          createdAt: '2026-12-12T10:00:00Z',
        };
        pagosByPedido[75] = [pago];
        details[75] = {
          ...details[75],
          montoSena: 8000,
          montoPagado: 8000,
          saldoPendiente: 7000,
          medioPago: 'TRANSFERENCIA',
        };
        return new Response(JSON.stringify(pago), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/75' && method === 'PUT') {
        details[75] = {
          ...details[75],
          estado: 'PENDIENTE_IMPRESION',
          fechaEstimada: '2026-12-26',
          productos: details[75].productos.map((prod) => ({
            ...prod,
            estadoProducto: 'PENDIENTE_IMPRESION',
          })),
        };
        return new Response(JSON.stringify(details[75]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/75/pagos/99' && method === 'DELETE') {
        pagosByPedido[75] = [];
        details[75] = {
          ...details[75],
          montoSena: 0,
          montoPagado: 0,
          saldoPendiente: 15000,
          medioPago: null,
        };
        return new Response(null, { status: 204 });
      }
      if (url === '/api/v1/pedidos/75' && method === 'DELETE') {
        delete details[75];
        return new Response(null, { status: 204 });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<PedidosView />);

    await waitFor(() => {
      expect(screen.getByText('Carlos Ruiz')).toBeInTheDocument();
    });

    const carlosRow = screen.getByText('Carlos Ruiz').closest('tr') as HTMLElement;
    await user.click(within(carlosRow).getByRole('button', { name: 'Ver' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Pedido #75' })).toBeInTheDocument();
    });

    // Open Registrar pago
    await user.click(screen.getByRole('button', { name: '+ Registrar pago' }));
    const pagoModal = await screen.findByRole('dialog', { name: /Registrar pago — Pedido #75/i });

    // Overpayment blocked inline
    const montoInput = within(pagoModal).getByLabelText(/Monto/i);
    await user.type(montoInput, '20000');
    await user.click(within(pagoModal).getByRole('button', { name: 'Guardar pago' }));
    expect(within(pagoModal).getByRole('alert')).toHaveTextContent(/saldo pendiente/i);

    // Valid SENA promotes SOLICITADO -> PENDIENTE_IMPRESION
    await user.clear(montoInput);
    await user.type(montoInput, '8000');
    await user.click(within(pagoModal).getByRole('button', { name: 'Guardar pago' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/75',
        expect.objectContaining({
          method: 'PUT',
          body: expect.stringContaining('"estado":"PENDIENTE_IMPRESION"'),
        }),
      );
    });

    // Void payment
    const detailPanel = screen.getByLabelText('Detalle del pedido');
    await user.click(within(detailPanel).getByRole('button', { name: 'Anular' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/75/pagos/99',
        expect.objectContaining({ method: 'DELETE' }),
      );
    });

    // Delete order via ConfirmDeleteModal
    await user.click(within(detailPanel).getByRole('button', { name: 'Eliminar' }));
    const delDialog = await screen.findByRole('dialog', { name: /¿Eliminar pedido #75\?/i });
    await user.click(within(delDialog).getByRole('button', { name: 'Eliminar' }));
    await waitFor(() => {
      expect(screen.queryByText('Carlos Ruiz')).not.toBeInTheDocument();
    });
  });

  it('supports quote-pending creation, order editing, independent product status update, and clean Realizado delivery', async () => {
    const { details, pagosByPedido } = createPedidosFixture();

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        const pagedOrCounts = respondPedidosListOrCounters(url, details);
        if (pagedOrCounts) {
          return pagedOrCounts;
        }
      }
      if (url === '/api/v1/clientes' && method === 'GET') {
        return new Response(
          JSON.stringify([
            {
              id: 1,
              nombreCompleto: 'Ana Gómez',
              apodo: 'Anita',
              whatsapp: null,
              instagram: null,
              createdAt: '2026-12-01T10:00:00Z',
            },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url === '/api/v1/pedidos' && method === 'POST') {
        const created: PedidoDetalle = {
          id: 77,
          numeroPedido: 77,
          clienteId: 1,
          clienteDisplay: 'Ana Gómez',
          fechaSolicitado: '2026-12-12',
          fechaSenado: null,
          fechaEstimada: '2026-12-26',
          fechaSaldado: null,
          fechaEntregado: null,
          montoSena: 0,
          montoPagado: 0,
          montoTotal: null,
          saldoPendiente: null,
          medioPago: null,
          estado: 'SOLICITADO',
          excepcionSena: false,
          excepcionPlazo: false,
          excepcionEntrega: false,
          notasExcepcion: null,
          notas: null,
          productos: [
            {
              id: 301,
              modeloId: null,
              modeloNombre: null,
              descripcionProducto: 'Prototipo custom',
              cantidad: 1,
              precioUnitario: null,
              subtotal: null,
              rutaArchivoAjustado: null,
              estadoProducto: 'SOLICITADO',
            },
          ],
          createdAt: '2026-12-12T10:00:00Z',
          updatedAt: '2026-12-12T10:00:00Z',
        };
        details[77] = created;
        pagosByPedido[77] = [];
        return new Response(JSON.stringify(created), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/77' && method === 'GET') {
        return new Response(JSON.stringify(details[77]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/77/pagos' && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/73' && method === 'GET') {
        return new Response(JSON.stringify(details[73]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/73/pagos' && method === 'GET') {
        return new Response(JSON.stringify(pagosByPedido[73]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/73' && method === 'PUT') {
        details[73] = { ...details[73], notas: 'Entregar con caja' };
        return new Response(JSON.stringify(details[73]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/74' && method === 'GET') {
        return new Response(JSON.stringify(details[74]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/74/pagos' && method === 'GET') {
        return new Response(JSON.stringify(pagosByPedido[74]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/74/productos/101/estado' && method === 'PATCH') {
        details[74] = {
          ...details[74],
          estado: 'REALIZADO',
          productos: [{ ...details[74].productos[0], estadoProducto: 'REALIZADO' }],
        };
        return new Response(JSON.stringify(details[74]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/73/entregar' && method === 'PATCH') {
        details[73] = { ...details[73], estado: 'ENTREGADO', fechaEntregado: '2026-12-12' };
        return new Response(JSON.stringify(details[73]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<PedidosView />);

    await waitFor(() => {
      expect(screen.getByText('Ana Gómez')).toBeInTheDocument();
    });

    // Create A cotizar order in SOLICITADO
    await user.click(screen.getByRole('button', { name: /Nuevo pedido/i }));
    await user.click(screen.getByRole('button', { name: /Buscar cliente/i }));
    const clientPicker = await screen.findByRole('dialog', { name: 'Buscar cliente' });
    await waitFor(() => {
      expect(within(clientPicker).getByText('Ana Gómez')).toBeInTheDocument();
    });
    await user.click(within(clientPicker).getByRole('button', { name: 'Elegir' }));

    await user.type(screen.getByLabelText(/Producto \/ descripción/i), 'Prototipo custom');
    expect(screen.getByTestId('pedido-total-estimado')).toHaveTextContent('A cotizar');
    expect(screen.getByLabelText(/Abonó total/i)).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Guardar pedido' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Pedido #77' })).toBeInTheDocument();
    });

    // Close detail, update product status on #74
    await user.click(screen.getByRole('button', { name: 'Cerrar detalle' }));
    const anaRow = screen.getByText('#74').closest('tr') as HTMLElement;
    await user.click(within(anaRow).getByRole('button', { name: 'Ver' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Pedido #74' })).toBeInTheDocument();
    });
    await user.selectOptions(
      screen.getByLabelText('Estado de Dragón Articulado 25cm'),
      'REALIZADO',
    );
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/74/productos/101/estado',
        expect.objectContaining({ method: 'PATCH' }),
      );
    });

    // Edit order #73 and deliver cleanly (no exception warning because Realizado & Saldo = 0)
    await user.click(screen.getByRole('button', { name: 'Cerrar detalle' }));
    const valRow = screen.getByText('Valentina Torres').closest('tr') as HTMLElement;
    await user.click(within(valRow).getByRole('button', { name: 'Editar' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Editar pedido #73' })).toBeInTheDocument();
    });
    await user.type(screen.getByLabelText('Notas del pedido'), 'Entregar con caja');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Pedido #73' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('checkbox', { name: /Entregado pedido #73/i }));
    const entDialog = await screen.findByRole('dialog', { name: /Entregar y finalizar — Pedido #73/i });
    expect(within(entDialog).getByText(/¿Querés dar por finalizado el pedido #73\?/i)).toBeInTheDocument();
    expect(within(entDialog).queryByLabelText(/Motivo de la excepción/i)).not.toBeInTheDocument();
    await user.click(within(entDialog).getByRole('button', { name: /Sí, dar por finalizado/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/73/entregar',
        expect.objectContaining({ method: 'PATCH' }),
      );
    });
  });

  it('allows quick Abonó total directly on ENTREGADO orders with pending balance and paginates by 10', async () => {
    const details: Record<number, PedidoDetalle> = {};
    for (let i = 1; i <= 12; i++) {
      const num = 60 + i;
      const isTarget = num === 72;
      details[num] = {
        id: num,
        numeroPedido: num,
        clienteId: 1,
        clienteDisplay: isTarget ? 'Cinthia' : `Cliente ${i}`,
        fechaSolicitado: `2026-09-${String(10 + i).padStart(2, '0')}`,
        fechaSenado: null,
        fechaEstimada: '2026-09-26',
        fechaSaldado: isTarget ? null : '2026-09-26',
        fechaEntregado: '2026-09-26',
        montoSena: 0,
        montoPagado: isTarget ? 0 : 10000,
        montoTotal: isTarget ? 11000 : 10000,
        saldoPendiente: isTarget ? 11000 : 0,
        medioPago: isTarget ? null : 'EFECTIVO',
        estado: 'ENTREGADO',
        excepcionSena: true,
        excepcionPlazo: false,
        excepcionEntrega: isTarget,
        notasExcepcion: isTarget ? 'Confirmada manualmente.' : null,
        notas: null,
        productos: [
          {
            id: num * 10,
            modeloId: null,
            modeloNombre: null,
            descripcionProducto: isTarget ? 'decoraciones' : `Item ${i}`,
            cantidad: 1,
            precioUnitario: isTarget ? 11000 : 10000,
            subtotal: isTarget ? 11000 : 10000,
            rutaArchivoAjustado: null,
            estadoProducto: 'REALIZADO',
          },
        ],
        createdAt: '2026-09-12T10:00:00Z',
        updatedAt: '2026-09-12T10:00:00Z',
      };
    }

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        const pagedOrCounts = respondPedidosListOrCounters(url, details);
        if (pagedOrCounts) {
          return pagedOrCounts;
        }
      }
      if (url === '/api/v1/pedidos/72' && method === 'GET') {
        return new Response(JSON.stringify(details[72]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/72/pagos' && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/72/pagos' && method === 'POST') {
        details[72] = {
          ...details[72],
          montoPagado: 11000,
          saldoPendiente: 0,
          medioPago: 'EFECTIVO',
          fechaSaldado: '2026-12-12',
        };
        return new Response(
          JSON.stringify({
            id: 501,
            pedidoId: 72,
            tipo: 'TOTAL',
            monto: 11000,
            medioPago: 'EFECTIVO',
            fechaPago: '2026-12-12',
            observacion: null,
            pedidoMontoPagado: 11000,
            pedidoSaldoPendiente: 0,
            pedidoMedioPago: 'EFECTIVO',
            pedidoFechaSaldado: '2026-12-12',
            createdAt: '2026-12-12T10:00:00Z',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<PedidosView />);

    expect(await screen.findByText('Mostrando 1–10 de 12 pedidos')).toBeInTheDocument();
    expect(screen.getByText('Página 1 de 2')).toBeInTheDocument();

    const cinthiaRow = screen.getByText('Cinthia').closest('tr') as HTMLElement;
    await user.click(within(cinthiaRow).getByRole('button', { name: 'Abonó total' }));

    const modal = await screen.findByRole('dialog', { name: /Cambiar estado — Pedido #72/i });
    expect(within(modal).getByText(/Confirmás que el cliente abonó el saldo restante/i)).toBeInTheDocument();
    await user.selectOptions(within(modal).getByLabelText(/Medio de pago/i), 'EFECTIVO');
    await user.click(within(modal).getByRole('button', { name: 'Confirmar pago total' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/72/pagos',
        expect.objectContaining({
          method: 'POST',
          body: expect.stringContaining('"monto":11000'),
        }),
      );
    });

    await waitFor(() => {
      const updatedRow = screen.getByText('Cinthia').closest('tr') as HTMLElement;
      expect(within(updatedRow).queryByRole('button', { name: 'Abonó total' })).not.toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Siguiente' }));
    expect(await screen.findByText('Mostrando 11–12 de 12 pedidos')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/pedidos/paginado?page=1&size=10',
      expect.objectContaining({ method: 'GET' }),
    );
  });
});
