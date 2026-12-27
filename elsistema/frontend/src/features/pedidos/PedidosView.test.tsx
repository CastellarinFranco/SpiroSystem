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
    const orden = parsed.searchParams.get('orden') ?? 'fecha_desc';

    const ESTADO_RANK: Record<string, number> = {
      SOLICITADO: 1,
      PENDIENTE_IMPRESION: 2,
      REALIZADO: 3,
      ENTREGADO: 4,
      CANCELADO: 5,
    };

    const all = Object.values(details).sort((a, b) => {
      const aNum = a.numeroPedido ?? 0;
      const bNum = b.numeroPedido ?? 0;
      if (orden === 'fecha_asc') {
        return (a.fechaSolicitado ?? '').localeCompare(b.fechaSolicitado ?? '') || aNum - bNum;
      }
      if (orden === 'entrega_asc') {
        return (
          (a.fechaEstimada ?? '9999-12-31').localeCompare(b.fechaEstimada ?? '9999-12-31') ||
          bNum - aNum
        );
      }
      if (orden === 'monto_desc') {
        return (b.montoTotal ?? -1) - (a.montoTotal ?? -1) || bNum - aNum;
      }
      if (orden === 'monto_asc') {
        return (
          (a.montoTotal ?? Number.MAX_SAFE_INTEGER) - (b.montoTotal ?? Number.MAX_SAFE_INTEGER) ||
          bNum - aNum
        );
      }
      if (orden === 'estado') {
        return (
          (ESTADO_RANK[a.estado] ?? 99) - (ESTADO_RANK[b.estado] ?? 99) ||
          bNum - aNum
        );
      }
      return (b.fechaSolicitado ?? '').localeCompare(a.fechaSolicitado ?? '') || bNum - aNum;
    });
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
    await user.click(screen.getByRole('button', { name: 'Nuevo cliente' }));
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

    // Void payment requires confirmation (cancel keeps payment, confirm calls DELETE)
    const detailPanel = screen.getByLabelText('Detalle del pedido');
    await user.click(within(detailPanel).getByRole('button', { name: 'Anular' }));
    const voidDialog = await screen.findByRole('dialog', { name: /¿Anular pago\?/i });
    await user.click(within(voidDialog).getByRole('button', { name: 'Cancelar' }));
    expect(fetchMock).not.toHaveBeenCalledWith('/api/v1/pedidos/75/pagos/99', expect.objectContaining({ method: 'DELETE' }));

    await user.click(within(detailPanel).getByRole('button', { name: 'Anular' }));
    const voidConfirmDialog = await screen.findByRole('dialog', { name: /¿Anular pago\?/i });
    await user.click(within(voidConfirmDialog).getByRole('button', { name: 'Anular pago' }));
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

  it('prevents contradictory quick pills vs estado/saldo dropdowns and supports sorting by monto, fecha, and estado', async () => {
    const { details } = createPedidosFixture();
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      const pagedOrCounts = respondPedidosListOrCounters(url, details);
      if (pagedOrCounts) {
        return pagedOrCounts;
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const user = userEvent.setup();
    render(<PedidosView />);

    await waitFor(() => {
      expect(screen.getByText('Ana Gómez')).toBeInTheDocument();
    });

    const estadoSelect = screen.getByLabelText('Estado') as HTMLSelectElement;
    const saldoSelect = screen.getByLabelText('Saldo') as HTMLSelectElement;
    const ordenSelect = screen.getByLabelText('Ordenar por') as HTMLSelectElement;
    const quickGroup = screen.getByRole('group', { name: 'Vistas rápidas de pedidos' });

    // 1) Select Estado = REALIZADO, then click quick pill Por imprimir -> resets Estado to ''
    await user.selectOptions(estadoSelect, 'REALIZADO');
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/paginado?page=0&size=10&estado=REALIZADO',
        expect.objectContaining({ method: 'GET' }),
      );
    });

    await user.click(within(quickGroup).getByRole('button', { name: /Por imprimir/i }));
    await waitFor(() => {
      expect(estadoSelect.value).toBe('');
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/paginado?page=0&size=10&filtro=POR_IMPRIMIR',
        expect.objectContaining({ method: 'GET' }),
      );
    });
    expect(within(quickGroup).getByRole('button', { name: /Por imprimir/i })).toHaveClass(
      'spiro-quick-pill--active',
    );

    // 2) With Por imprimir active, select Estado = REALIZADO -> resets quickFilter to ALL
    await user.selectOptions(estadoSelect, 'REALIZADO');
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/paginado?page=0&size=10&estado=REALIZADO',
        expect.objectContaining({ method: 'GET' }),
      );
    });
    expect(within(quickGroup).getByRole('button', { name: /Por imprimir/i })).not.toHaveClass(
      'spiro-quick-pill--active',
    );
    expect(within(quickGroup).getByRole('button', { name: /Todos/i })).toHaveClass(
      'spiro-quick-pill--active',
    );

    // 3) Quick pill Con saldo pendiente vs Saldo dropdown (both directions)
    await user.click(within(quickGroup).getByRole('button', { name: /Con saldo pendiente/i }));
    await waitFor(() => {
      expect(estadoSelect.value).toBe('');
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/paginado?page=0&size=10&filtro=SALDO_PENDIENTE',
        expect.objectContaining({ method: 'GET' }),
      );
    });

    await user.selectOptions(saldoSelect, 'saldado');
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/paginado?page=0&size=10&saldo=saldado',
        expect.objectContaining({ method: 'GET' }),
      );
    });
    expect(within(quickGroup).getByRole('button', { name: /Todos/i })).toHaveClass(
      'spiro-quick-pill--active',
    );

    await user.click(within(quickGroup).getByRole('button', { name: /Con saldo pendiente/i }));
    await waitFor(() => {
      expect(saldoSelect.value).toBe('');
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/paginado?page=0&size=10&filtro=SALDO_PENDIENTE',
        expect.objectContaining({ method: 'GET' }),
      );
    });

    // Reset back to Todos before verifying sorting
    await user.click(within(quickGroup).getByRole('button', { name: /Todos/i }));
    await waitFor(() => {
      expect(screen.getByText('Valentina Torres')).toBeInTheDocument();
    });

    // 4) Sort by monto_desc -> Valentina ($24k), Ana ($20k), Carlos ($15k)
    await user.selectOptions(ordenSelect, 'monto_desc');
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/paginado?page=0&size=10&orden=monto_desc',
        expect.objectContaining({ method: 'GET' }),
      );
    });
    const rowsMontoDesc = screen.getAllByRole('row').slice(1);
    expect(within(rowsMontoDesc[0]).getByText('Valentina Torres')).toBeInTheDocument();
    expect(within(rowsMontoDesc[1]).getByText('Ana Gómez')).toBeInTheDocument();
    expect(within(rowsMontoDesc[2]).getByText('Carlos Ruiz')).toBeInTheDocument();

    // 5) Sort by estado (grouped) -> SOLICITADO (Carlos), PENDIENTE_IMPRESION (Ana), REALIZADO (Valentina)
    await user.selectOptions(ordenSelect, 'estado');
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/paginado?page=0&size=10&orden=estado',
        expect.objectContaining({ method: 'GET' }),
      );
    });
    const rowsEstado = screen.getAllByRole('row').slice(1);
    expect(within(rowsEstado[0]).getByText('Carlos Ruiz')).toBeInTheDocument();
    expect(within(rowsEstado[1]).getByText('Ana Gómez')).toBeInTheDocument();
    expect(within(rowsEstado[2]).getByText('Valentina Torres')).toBeInTheDocument();

    // 6) Limpiar filtros resets Ordenar por back to fecha_desc
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    await waitFor(() => {
      expect(ordenSelect.value).toBe('fecha_desc');
      expect(estadoSelect.value).toBe('');
      expect(saldoSelect.value).toBe('');
      expect(within(quickGroup).getByRole('button', { name: /Todos/i })).toHaveClass(
        'spiro-quick-pill--active',
      );
    });
  });

  it('rounds floating-point totals to 2 decimals, avoids duplicate payment on partial promotion failure, and asks confirmation on 422', async () => {
    const { details, pagosByPedido } = createPedidosFixture();
    let pagoPostCount = 0;
    let pagoPutAttempt = 0;
    let cePutAttempt = 0;
    let cePostCount = 0;
    let createdPayload: Record<string, unknown> | null = null;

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
            { id: 1, nombreCompleto: 'Ana Gómez', apodo: null, whatsapp: null, instagram: null, createdAt: '2026-12-01T10:00:00Z' },
          ]),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url === '/api/v1/pedidos' && method === 'POST') {
        createdPayload = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        const created: PedidoDetalle = {
          ...details[75],
          id: 90,
          numeroPedido: 90,
          clienteId: 1,
          clienteDisplay: 'Ana Gómez',
          montoTotal: 30.3,
          montoSena: 30.3,
          montoPagado: 30.3,
          saldoPendiente: 0,
        };
        details[90] = created;
        pagosByPedido[90] = [];
        return new Response(JSON.stringify(created), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/90' && method === 'GET') {
        return new Response(JSON.stringify(details[90]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/90/pagos' && method === 'GET') {
        return new Response(JSON.stringify(pagosByPedido[90]), {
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
      if (url === '/api/v1/pedidos/75/pagos' && method === 'GET') {
        return new Response(JSON.stringify(pagosByPedido[75]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/75/pagos' && method === 'POST') {
        pagoPostCount += 1;
        cePostCount += 1;
        const pago: PagoPedido = {
          id: 201 + pagoPostCount,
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
        return new Response(JSON.stringify(pago), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/75' && method === 'PUT') {
        const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
        if (pagoPutAttempt === 0) {
          pagoPutAttempt += 1;
          // Also assert fechaEstimada was NOT fabricated from fechaSolicitado when original was null
          expect(body.fechaEstimada).toBeNull();
          return new Response(
            JSON.stringify({ status: 500, code: 'INTERNAL_ERROR', message: 'Fallo temporal de red' }),
            { status: 500, headers: { 'Content-Type': 'application/json' } },
          );
        }
        cePutAttempt += 1;
        if (!body.excepcionPlazo) {
          return new Response(
            JSON.stringify({
              status: 422,
              code: 'RN-PE-04',
              message: 'Plazo fuera de ventana 7-30 dias',
              confirmationField: 'excepcionPlazo',
              requiresExceptionConfirmation: true,
            }),
            { status: 422, headers: { 'Content-Type': 'application/json' } },
          );
        }
        details[75] = {
          ...details[75],
          estado: 'PENDIENTE_IMPRESION',
          excepcionPlazo: true,
          notasExcepcion: (body.notasExcepcion as string | null) ?? null,
        };
        return new Response(JSON.stringify(details[75]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<PedidosView />);

    await waitFor(() => {
      expect(screen.getByText('Carlos Ruiz')).toBeInTheDocument();
    });

    // A) Floating-point precision on PedidoFormView: 10.10 + 20.20 = 30.3 and 50% of 2.01 = 1.01
    await user.click(screen.getByRole('button', { name: /Nuevo pedido/i }));
    await user.click(screen.getByRole('button', { name: /Buscar cliente/i }));
    const cliDialog = await screen.findByRole('dialog', { name: 'Buscar cliente' });
    await user.click(await within(cliDialog).findByText('Ana Gómez'));

    await user.type(screen.getByLabelText(/Producto \/ descripción/i), 'Pieza A');
    const firstPrice = screen.getByLabelText(/Precio unitario \(\$\)/i);
    await user.type(firstPrice, '2.01');
    await user.click(screen.getByLabelText(/Abonó seña/i));
    await user.click(screen.getByRole('button', { name: /Usar 50% sugerido/i }));
    expect((screen.getByLabelText(/Seña abonada/i) as HTMLInputElement).value).toBe('1.01');

    await user.clear(firstPrice);
    await user.type(firstPrice, '10.10');
    await user.click(screen.getByRole('button', { name: /Agregar producto/i }));
    const descInputs = screen.getAllByLabelText(/Producto \/ descripción/i);
    const priceInputs = screen.getAllByLabelText(/Precio unitario \(\$\)/i);
    await user.type(descInputs[1], 'Pieza B');
    await user.type(priceInputs[1], '20.20');

    const senaInput = screen.getByLabelText(/Seña abonada/i);
    await user.clear(senaInput);
    await user.type(senaInput, '30.30');
    await user.click(screen.getByRole('button', { name: 'Guardar pedido' }));

    await waitFor(() => {
      expect(createdPayload).not.toBeNull();
    });
    const savedOrderPayload = createdPayload as unknown as Record<string, unknown>;
    expect(savedOrderPayload.montoTotal).toBe(30.3);
    expect(savedOrderPayload.montoSena).toBe(30.3);

    // B) PagoFormModal partial failure: retry does NOT call POST /pagos twice
    const carlosRow = screen.getByText('Carlos Ruiz').closest('tr') as HTMLElement;
    await user.click(within(carlosRow).getByRole('button', { name: 'Ver' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Pedido #75' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: '+ Registrar pago' }));
    const pagoModal = await screen.findByRole('dialog', { name: /Registrar pago — Pedido #75/i });
    await user.type(within(pagoModal).getByLabelText(/Monto/i), '8000');
    await user.click(within(pagoModal).getByRole('button', { name: 'Guardar pago' }));

    await waitFor(() => {
      expect(within(pagoModal).getByRole('alert')).toHaveTextContent(/Fallo temporal de red/i);
    });
    expect(pagoPostCount).toBe(1);

    // Retry promotion -> hits 422, still does NOT call POST /pagos again
    await user.click(within(pagoModal).getByRole('button', { name: /Reintentar cambio de estado/i }));
    const excModal = await screen.findByRole('dialog', { name: /Confirmar excepción/i });
    expect(pagoPostCount).toBe(1);
    await user.click(within(excModal).getByRole('button', { name: /Cancelar/i }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // C) CambiarEstadoPedidoModal must prompt ExceptionConfirmModal on 422 (no silent bypass) and not duplicate POST /pagos
    pagoPostCount = 0;
    cePostCount = 0;
    cePutAttempt = 0;
    const detailPanel = screen.getByLabelText('Detalle del pedido');
    const cambiarEstadoBtn = await within(detailPanel).findByRole('button', { name: /Cambiar estado/i });
    await user.click(cambiarEstadoBtn);
    const ceModal = await screen.findByRole('dialog', { name: /Cambiar estado — Pedido #75/i });
    await user.click(within(ceModal).getByRole('button', { name: /Abonó seña/i }));
    await user.click(within(ceModal).getByRole('button', { name: 'Confirmar seña' }));

    const ceExcModal = await screen.findByRole('dialog', { name: /Confirmar excepción/i });
    expect(within(ceExcModal).getByText(/Plazo fuera de ventana/i)).toBeInTheDocument();
    expect(cePostCount).toBe(1);
    expect(cePutAttempt).toBe(1);

    await user.type(within(ceExcModal).getByLabelText(/Motivo/i), 'Acordado con cliente');
    await user.click(within(ceExcModal).getByRole('button', { name: /Confirmar excepción/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/75',
        expect.objectContaining({
          method: 'PUT',
          body: expect.stringContaining('"excepcionPlazo":true'),
        }),
      );
    });
    expect(cePostCount).toBe(1);
  });

  it('handles 422 excepcionSena on item status change, clears stale detail on switch, and enforces payment rules on paid/partial orders', async () => {
    const { details } = createPedidosFixture();
    // #75 starts SOLICITADO, total 10000, pagado 0. #76 SOLICITADO total 10000, pagado 10000 (saldado).
    // #77 SOLICITADO total 10000, pagado 4000, saldo 6000 (partial deposit).
    details[76] = {
      id: 76,
      numeroPedido: 76,
      clienteId: 1,
      clienteDisplay: 'Ana Gómez',
      fechaSolicitado: '2026-12-11',
      fechaSenado: '2026-12-11',
      fechaEstimada: '2026-12-25',
      fechaSaldado: '2026-12-11',
      fechaEntregado: null,
      montoSena: 0,
      montoPagado: 10000,
      montoTotal: 10000,
      saldoPendiente: 0,
      medioPago: 'TRANSFERENCIA',
      estado: 'SOLICITADO',
      excepcionSena: false,
      excepcionPlazo: false,
      excepcionEntrega: false,
      notasExcepcion: null,
      notas: null,
      productos: [
        {
          id: 760,
          modeloId: null,
          modeloNombre: null,
          descripcionProducto: 'Caja Saldada',
          cantidad: 1,
          precioUnitario: 10000,
          subtotal: 10000,
          rutaArchivoAjustado: null,
          estadoProducto: 'SOLICITADO',
        },
      ],
      createdAt: '2026-12-11T10:00:00Z',
      updatedAt: '2026-12-11T10:00:00Z',
    };
    details[77] = {
      ...details[76],
      id: 77,
      numeroPedido: 77,
      clienteDisplay: 'Mateo Parcial',
      fechaSaldado: null,
      montoSena: 4000,
      montoPagado: 4000,
      saldoPendiente: 6000,
      productos: [
        {
          id: 770,
          modeloId: null,
          modeloNombre: null,
          descripcionProducto: 'Pieza Parcial',
          cantidad: 1,
          precioUnitario: 10000,
          subtotal: 10000,
          rutaArchivoAjustado: null,
          estadoProducto: 'SOLICITADO',
        },
      ],
    };

    let resolveDelayed75: ((res: Response) => void) | null = null;
    let put76Payload: Record<string, unknown> | null = null;
    let prod75ExcConfirmed = false;
    let pago77Calls = 0;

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
        return await new Promise<Response>((resolve) => {
          resolveDelayed75 = resolve;
        });
      }
      if (url.match(/^\/api\/v1\/pedidos\/\d+\/pagos$/) && method === 'GET') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const getMatch = url.match(/^\/api\/v1\/pedidos\/(\d+)$/);
      if (getMatch && method === 'GET') {
        const id = Number(getMatch[1]);
        return new Response(JSON.stringify(details[id]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/75/productos/102/estado' && method === 'PATCH') {
        if (!prod75ExcConfirmed) {
          return new Response(
            JSON.stringify({
              status: 422,
              code: 'BUSINESS_RULE_VIOLATION',
              ruleCode: 'RN-PE-03',
              confirmationField: 'excepcionSena',
              message: 'Seña menor al 50% sugerido.',
            }),
            { status: 422, headers: { 'Content-Type': 'application/json' } },
          );
        }
        details[75] = {
          ...details[75],
          estado: 'REALIZADO',
          excepcionSena: true,
          productos: [{ ...details[75].productos[0], estadoProducto: 'REALIZADO' }],
        };
        return new Response(JSON.stringify(details[75]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/75' && method === 'PUT') {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        if (body.excepcionSena) {
          prod75ExcConfirmed = true;
        }
        details[75] = { ...details[75], excepcionSena: Boolean(body.excepcionSena) };
        return new Response(JSON.stringify(details[75]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/76' && method === 'PUT') {
        put76Payload = JSON.parse(String(init?.body)) as Record<string, unknown>;
        details[76] = {
          ...details[76],
          estado: 'PENDIENTE_IMPRESION',
          excepcionSena: Boolean(put76Payload.excepcionSena),
        };
        return new Response(JSON.stringify(details[76]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/pedidos/77/pagos' && method === 'POST') {
        pago77Calls++;
        return new Response(
          JSON.stringify({
            id: 901,
            pedidoId: 77,
            tipo: 'SENA',
            monto: 2000,
            medioPago: 'TRANSFERENCIA',
            fechaPago: '2026-12-12',
            observacion: null,
            pedidoMontoPagado: 6000,
            pedidoSaldoPendiente: 4000,
            pedidoMedioPago: 'TRANSFERENCIA',
            pedidoFechaSaldado: null,
            createdAt: '2026-12-12T10:00:00Z',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<PedidosView />);

    await waitFor(() => {
      expect(screen.getByText('#76')).toBeInTheDocument();
    });

    // 1. Open #76 (already paid SOLICITADO) -> + Registrar pago disabled, CambiarEstado allows direct move without excepcionSena
    const row76 = screen.getByText('#76').closest('tr') as HTMLElement;
    await user.click(within(row76).getByRole('button', { name: 'Ver' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Pedido #76' })).toBeInTheDocument();
    });
    const detailPanel = screen.getByLabelText('Detalle del pedido');
    expect(within(detailPanel).getByRole('button', { name: '+ Registrar pago' })).toBeDisabled();

    await user.click(within(detailPanel).getByRole('button', { name: 'Cambiar estado' }));
    const ce76 = await screen.findByRole('dialog', { name: /Cambiar estado — Pedido #76/i });
    expect(within(ce76).queryByRole('button', { name: /sin seña/i })).not.toBeInTheDocument();
    await user.click(within(ce76).getByRole('button', { name: /Pasar a Pendiente de impresión/i }));
    await user.click(within(ce76).getByRole('button', { name: /Sí, pasar a pendiente/i }));
    await waitFor(() => {
      expect(put76Payload).not.toBeNull();
    });
    expect((put76Payload as unknown as Record<string, unknown>).excepcionSena).toBe(false);

    // 2. Switch quickly from #76 to delayed #75 -> stale #76 heading must clear immediately
    const row75 = screen.getByText('#75').closest('tr') as HTMLElement;
    await user.click(within(row75).getByRole('button', { name: 'Ver' }));
    expect(screen.queryByRole('heading', { name: 'Pedido #76' })).not.toBeInTheDocument();

    (resolveDelayed75 as ((res: Response) => void) | null)?.(
      new Response(JSON.stringify(details[75]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Pedido #75' })).toBeInTheDocument();
    });

    // 3. Change product status on #75 -> hits 422 excepcionSena -> opens ExceptionConfirmModal -> confirms and retries PATCH
    await user.selectOptions(screen.getByLabelText('Estado de Soporte Auriculares'), 'REALIZADO');
    const prodExcModal = await screen.findByRole('dialog', { name: /Confirmar excepción/i });
    await user.type(within(prodExcModal).getByLabelText(/Motivo/i), 'Cliente conocido');
    await user.click(within(prodExcModal).getByRole('button', { name: /Confirmar excepción/i }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/pedidos/75/productos/102/estado',
        expect.objectContaining({ method: 'PATCH' }),
      );
      expect(prod75ExcConfirmed).toBe(true);
    });

    // 4. Order #77 (pagado 4000 / total 10000 -> saldo 6000)
    const row77 = screen.getByText('#77').closest('tr') as HTMLElement;
    await user.click(within(row77).getByRole('button', { name: 'Ver' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Pedido #77' })).toBeInTheDocument();
    });

    // PagoFormModal blocks TOTAL with amount < saldoPendiente
    await user.click(within(detailPanel).getByRole('button', { name: '+ Registrar pago' }));
    const pagoModal77 = await screen.findByRole('dialog', { name: /Registrar pago — Pedido #77/i });
    await user.selectOptions(within(pagoModal77).getByLabelText('Tipo'), 'TOTAL');
    const montoInput77 = within(pagoModal77).getByLabelText(/Monto/i) as HTMLInputElement;
    expect(montoInput77.value).toBe('6000');
    await user.clear(montoInput77);
    await user.type(montoInput77, '1000');
    await user.click(within(pagoModal77).getByRole('button', { name: 'Guardar pago' }));
    expect(within(pagoModal77).getByRole('alert')).toHaveTextContent(/saldo pendiente/i);
    expect(pago77Calls).toBe(0);
    await user.click(within(pagoModal77).getByRole('button', { name: 'Cancelar' }));

    // CambiarEstadoPedidoModal abono-sena validates max against saldoPendiente (6000) & sums montoPagado (4000 + 2000 = 6000 >= 5000 -> no 50% warning!)
    await user.click(within(detailPanel).getByRole('button', { name: 'Cambiar estado' }));
    const ce77 = await screen.findByRole('dialog', { name: /Cambiar estado — Pedido #77/i });
    await user.click(within(ce77).getByRole('button', { name: /Abonó seña/i }));
    const ceMonto = within(ce77).getByLabelText(/Monto/i);
    await user.clear(ceMonto);
    await user.type(ceMonto, '7000');
    expect(within(ce77).getByRole('alert')).toHaveTextContent(/saldo pendiente/i);
    await user.clear(ceMonto);
    await user.type(ceMonto, '2000');
    expect(within(ce77).queryByText(/menor al 50%/i)).not.toBeInTheDocument();
  });

  it('keeps null fechaEstimada on edit, validates decimal qty and negative/3-decimal prices, and merges notes on delivery', async () => {
    const { details } = createPedidosFixture();
    details[78] = {
      id: 78,
      numeroPedido: 78,
      clienteId: 1,
      clienteDisplay: 'Ana Gómez',
      fechaSolicitado: '2026-12-10',
      fechaSenado: null,
      fechaEstimada: null,
      fechaSaldado: null,
      fechaEntregado: null,
      montoSena: 0,
      montoPagado: 0,
      montoTotal: 5000,
      saldoPendiente: 5000,
      medioPago: null,
      estado: 'SOLICITADO',
      excepcionSena: true,
      excepcionPlazo: false,
      excepcionEntrega: false,
      notasExcepcion: 'Seña acordada',
      notas: null,
      productos: [
        {
          id: 780,
          modeloId: null,
          modeloNombre: null,
          descripcionProducto: 'Llavero cancelado',
          cantidad: 1,
          precioUnitario: 2000,
          subtotal: 2000,
          rutaArchivoAjustado: null,
          estadoProducto: 'CANCELADO',
        },
        {
          id: 781,
          modeloId: null,
          modeloNombre: null,
          descripcionProducto: 'Mate activo',
          cantidad: 1,
          precioUnitario: 5000,
          subtotal: 5000,
          rutaArchivoAjustado: null,
          estadoProducto: 'SOLICITADO',
        },
      ],
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    };

    let deliverPayload: Record<string, unknown> | null = null;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        const pagedOrCounts = respondPedidosListOrCounters(url, details);
        if (pagedOrCounts) return pagedOrCounts;
      }
      if (url === '/api/v1/pedidos/78' && method === 'GET') {
        return new Response(JSON.stringify(details[78]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url === '/api/v1/pedidos/78/pagos' && method === 'GET') {
        return new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url === '/api/v1/pedidos/74' && method === 'GET') {
        return new Response(JSON.stringify(details[74]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url === '/api/v1/pedidos/74/pagos' && method === 'GET') {
        return new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      if (url === '/api/v1/pedidos/74/entregar' && method === 'PATCH') {
        deliverPayload = JSON.parse(String(init?.body)) as Record<string, unknown>;
        details[74] = { ...details[74], estado: 'ENTREGADO', excepcionEntrega: true, notasExcepcion: deliverPayload.notasExcepcion as string };
        return new Response(JSON.stringify(details[74]), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    details[74] = {
      ...details[74],
      excepcionSena: true,
      notasExcepcion: 'Seña acordada',
    };

    const user = userEvent.setup();
    render(<PedidosView />);
    await waitFor(() => {
      expect(screen.getByText('#78')).toBeInTheDocument();
    });

    const row78 = screen.getByText('#78').closest('tr') as HTMLElement;
    expect(within(row78).queryByRole('checkbox', { name: /Marcar pedido #78 como entregado/i })).not.toBeInTheDocument();
    await user.click(within(row78).getByRole('button', { name: 'Editar' }));
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Editar pedido #78' })).toBeInTheDocument();
    });

    // Keeps null fechaEstimada empty instead of fabricating +14 days
    expect((screen.getByLabelText(/Fecha estimada de entrega/i) as HTMLInputElement).value).toBe('');
    // Cancelled item badge visible
    expect(screen.getByText('Cancelado')).toBeInTheDocument();

    // Rejects decimal quantity 1.9
    const qtyInputs = screen.getAllByLabelText(/Cantidad/i);
    await user.clear(qtyInputs[1]);
    await user.type(qtyInputs[1], '1.9');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/entero/i);

    // Rejects price with > 2 decimals
    await user.clear(qtyInputs[1]);
    await user.type(qtyInputs[1], '1');
    const priceInputs = screen.getAllByLabelText(/Precio unitario \(\$\)/i);
    await user.clear(priceInputs[1]);
    await user.type(priceInputs[1], '10.123');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/decimales/i);

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await user.click(within(screen.getByText('#74').closest('tr') as HTMLElement).getByRole('checkbox', { name: /Marcar pedido #74 como entregado/i }));
    const entDialog = await screen.findByRole('dialog', { name: /Entregar y finalizar — Pedido #74/i });
    await user.type(within(entDialog).getByLabelText(/Motivo de la excepción/i), 'Paga viernes');
    await user.click(within(entDialog).getByRole('button', { name: /Sí, finalizar con excepción/i }));

    await waitFor(() => {
      expect(deliverPayload).not.toBeNull();
    });
    expect((deliverPayload as unknown as Record<string, unknown>).notasExcepcion).toBe('Seña acordada · Paga viernes');
  });

  it('hides delivery checkbox in table and detail panel for SOLICITADO orders (both priced and A cotizar)', async () => {
    const { details, pagosByPedido } = createPedidosFixture();
    details[69] = {
      id: 69,
      numeroPedido: 69,
      clienteId: 4,
      clienteDisplay: 'Tío Mario',
      fechaSolicitado: '2026-12-09',
      fechaSenado: null,
      fechaEstimada: null,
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
          id: 690,
          modeloId: null,
          modeloNombre: null,
          descripcionProducto: 'Consulta especial',
          cantidad: 1,
          precioUnitario: null,
          subtotal: null,
          rutaArchivoAjustado: null,
          estadoProducto: 'SOLICITADO',
        },
      ],
      createdAt: '2026-12-09T10:00:00Z',
      updatedAt: '2026-12-09T10:00:00Z',
    };
    pagosByPedido[69] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        const pagedOrCounts = respondPedidosListOrCounters(url, details);
        if (pagedOrCounts) return pagedOrCounts;
        const matchDetail = /^\/api\/v1\/pedidos\/(\d+)$/.exec(url);
        if (matchDetail) {
          const id = Number(matchDetail[1]);
          return new Response(JSON.stringify(details[id]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        const matchPagos = /^\/api\/v1\/pedidos\/(\d+)\/pagos$/.exec(url);
        if (matchPagos) {
          const id = Number(matchPagos[1]);
          return new Response(JSON.stringify(pagosByPedido[id] ?? []), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<PedidosView />);

    await waitFor(() => {
      expect(screen.getByText('Tío Mario')).toBeInTheDocument();
    });

    // SOLICITADO sin precio (#69) -> sin checkbox, muestra guion
    const marioRow = screen.getByText('Tío Mario').closest('tr') as HTMLElement;
    expect(within(marioRow).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(marioRow).getAllByText('—').length).toBeGreaterThanOrEqual(1);

    // SOLICITADO con precio (#75) -> sin checkbox, muestra guion
    const carlosRow = screen.getByText('Carlos Ruiz').closest('tr') as HTMLElement;
    expect(within(carlosRow).queryByRole('checkbox')).not.toBeInTheDocument();
    expect(within(carlosRow).getAllByText('—').length).toBeGreaterThanOrEqual(1);

    // PENDIENTE_IMPRESION (#74) y REALIZADO (#73) siguen mostrando checkbox Entregar
    const anaRow = screen.getByText('Ana Gómez').closest('tr') as HTMLElement;
    expect(within(anaRow).getByRole('checkbox', { name: /Marcar pedido #74 como entregado/i })).toBeInTheDocument();
    const valRow = screen.getByText('Valentina Torres').closest('tr') as HTMLElement;
    expect(within(valRow).getByRole('checkbox', { name: /Marcar pedido #73 como entregado/i })).toBeInTheDocument();

    // Panel de detalle para SOLICITADO sin precio (#69) tampoco muestra checkbox Entregado
    await user.click(within(marioRow).getByRole('button', { name: 'Ver' }));
    const detailPanel = screen.getByLabelText('Detalle del pedido');
    await waitFor(() => {
      expect(within(detailPanel).getByRole('heading', { name: 'Pedido #69' })).toBeInTheDocument();
    });
    expect(within(detailPanel).queryByRole('checkbox', { name: /Entregado pedido #69/i })).not.toBeInTheDocument();

    // Panel de detalle para SOLICITADO con precio (#75) tampoco muestra checkbox Entregado
    await user.click(within(carlosRow).getByRole('button', { name: 'Ver' }));
    await waitFor(() => {
      expect(within(detailPanel).getByRole('heading', { name: 'Pedido #75' })).toBeInTheDocument();
    });
    expect(within(detailPanel).queryByRole('checkbox', { name: /Entregado pedido #75/i })).not.toBeInTheDocument();

    // Panel de detalle para PENDIENTE_IMPRESION (#74) sí muestra checkbox Entregado
    await user.click(within(anaRow).getByRole('button', { name: 'Ver' }));
    await waitFor(() => {
      expect(within(detailPanel).getByRole('heading', { name: 'Pedido #74' })).toBeInTheDocument();
    });
    expect(within(detailPanel).getByRole('checkbox', { name: /Entregado pedido #74/i })).toBeInTheDocument();
  });

  it('requires explicit confirmation on unexpected 422 excepcionEntrega instead of silently retrying', async () => {
    const { details, pagosByPedido } = createPedidosFixture();
    let patchCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        const pagedOrCounts = respondPedidosListOrCounters(url, details);
        if (pagedOrCounts) return pagedOrCounts;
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
      if (url === '/api/v1/pedidos/73/entregar' && method === 'PATCH') {
        patchCalls += 1;
        const body = JSON.parse(String(init?.body ?? '{}')) as { excepcionEntrega?: boolean; notasExcepcion?: string };
        if (!body.excepcionEntrega) {
          return new Response(
            JSON.stringify({
              status: 422,
              code: 'RN-PE-05',
              message: 'El pedido tiene saldo pendiente.',
              confirmationField: 'excepcionEntrega',
              requiresExceptionConfirmation: true,
            }),
            { status: 422, headers: { 'Content-Type': 'application/json' } },
          );
        }
        details[73] = { ...details[73], estado: 'ENTREGADO', excepcionEntrega: true, notasExcepcion: body.notasExcepcion ?? null };
        return new Response(JSON.stringify(details[73]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<PedidosView />);
    await waitFor(() => {
      expect(screen.getByText('Valentina Torres')).toBeInTheDocument();
    });

    const valRow = screen.getByText('Valentina Torres').closest('tr') as HTMLElement;
    await user.click(within(valRow).getByRole('checkbox', { name: /Marcar pedido #73 como entregado/i }));
    const entDialog = await screen.findByRole('dialog', { name: /Entregar y finalizar — Pedido #73/i });

    // Primer clic NO debe reintentar silenciosamente con excepcionEntrega: true
    await user.click(within(entDialog).getByRole('button', { name: 'Sí, dar por finalizado' }));
    expect(await within(entDialog).findByText(/El pedido tiene saldo pendiente/i)).toBeInTheDocument();
    expect(patchCalls).toBe(1);

    // Recién al confirmar explícitamente se envía el segundo PATCH con excepcionEntrega: true
    await user.type(within(entDialog).getByLabelText(/Motivo de la excepción/i), 'Pago diferido');
    await user.click(within(entDialog).getByRole('button', { name: 'Sí, finalizar con excepción' }));
    await waitFor(() => {
      expect(patchCalls).toBe(2);
    });
  });

  it('computes exact 50% deposit in integer cents in PedidoFormView and CambiarEstadoPedidoModal', async () => {
    const { details, pagosByPedido } = createPedidosFixture();
    details[80] = {
      ...details[75],
      id: 80,
      numeroPedido: 80,
      clienteDisplay: 'Carlos Centavos',
      montoTotal: 4.27,
      saldoPendiente: 4.27,
      productos: [
        {
          ...details[75].productos[0],
          id: 800,
          precioUnitario: 4.27,
          subtotal: 4.27,
        },
      ],
    };
    pagosByPedido[80] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        const pagedOrCounts = respondPedidosListOrCounters(url, details);
        if (pagedOrCounts) return pagedOrCounts;
        if (url === '/api/v1/pedidos/80') {
          return new Response(JSON.stringify(details[80]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<PedidosView />);
    await waitFor(() => {
      expect(screen.getByText('Carlos Centavos')).toBeInTheDocument();
    });

    // CambiarEstadoPedidoModal con total 4.27 -> ceilHalfMoney = 2.14 (no 2.13)
    const row80 = screen.getByText('Carlos Centavos').closest('tr') as HTMLElement;
    await user.click(within(row80).getByRole('button', { name: 'Cambiar estado' }));
    const ceDialog = await screen.findByRole('dialog', { name: /Cambiar estado — Pedido #80/i });
    await user.click(within(ceDialog).getByRole('button', { name: /Abonó seña/i }));
    expect((within(ceDialog).getByLabelText(/Monto \(\$\)/i) as HTMLInputElement).value).toBe('2.14');
    await user.click(within(ceDialog).getByRole('button', { name: 'Volver' }));
    await user.click(within(ceDialog).getAllByRole('button', { name: 'Cerrar' })[0]);

    // PedidoFormView con total 1.10 -> "Usar 50% sugerido" = 0.55 (no 0.56)
    await user.click(screen.getByRole('button', { name: /Nuevo pedido/i }));
    await user.type(screen.getByLabelText('Precio unitario ($)'), '1.10');
    await user.click(screen.getByLabelText(/Abonó seña/i));
    await user.click(screen.getByRole('button', { name: 'Usar 50% sugerido' }));
    expect((screen.getByLabelText(/Seña abonada/i) as HTMLInputElement).value).toBe('0.55');
  });

  it('pluralizes item count label as 1 ítem vs N ítems', async () => {
    const { details } = createPedidosFixture();
    details[81] = {
      ...details[75],
      id: 81,
      numeroPedido: 81,
      clienteDisplay: 'Dos Items',
      productos: [
        { ...details[75].productos[0], id: 810 },
        { ...details[75].productos[0], id: 811, descripcionProducto: 'Segundo producto' },
      ],
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        const pagedOrCounts = respondPedidosListOrCounters(url, details);
        if (pagedOrCounts) return pagedOrCounts;
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    render(<PedidosView />);
    await waitFor(() => {
      expect(screen.getByText('Dos Items')).toBeInTheDocument();
    });

    const row81 = screen.getByText('Dos Items').closest('tr') as HTMLElement;
    expect(within(row81).getByText('2 ítems')).toBeInTheDocument();
    expect(screen.getAllByText('1 ítem').length).toBeGreaterThan(0);
    expect(screen.queryByText(/ítem\(s\)/i)).not.toBeInTheDocument();
  });

  it('shows Eliminados pill next to Atrasados, displays deleted orders without number, and allows retaking as new order', async () => {
    const user = userEvent.setup();
    const deletedDetail: PedidoDetalle = {
      id: 99,
      numeroPedido: null,
      clienteId: 5,
      clienteDisplay: 'Cliente Eliminado',
      clienteActivo: false,
      deletedAt: '2026-12-26T20:00:00Z',
      fechaSolicitado: '2026-12-20',
      fechaSenado: null,
      fechaEstimada: null,
      fechaSaldado: null,
      fechaEntregado: null,
      montoSena: 0,
      montoPagado: 0,
      montoTotal: null,
      saldoPendiente: null,
      medioPago: null,
      estado: 'CANCELADO',
      excepcionSena: false,
      excepcionPlazo: false,
      excepcionEntrega: false,
      notasExcepcion: null,
      notas: 'Consulta vieja',
      productos: [
        {
          id: 991,
          modeloId: null,
          modeloNombre: null,
          descripcionProducto: 'Llavero dragón',
          cantidad: 2,
          precioUnitario: null,
          subtotal: null,
          rutaArchivoAjustado: null,
          estadoProducto: 'CANCELADO',
        },
      ],
      createdAt: '2026-12-20T10:00:00Z',
      updatedAt: '2026-12-26T20:00:00Z',
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/pedidos/contadores')) {
        return new Response(
          JSON.stringify({
            todos: 1,
            enConsulta: 0,
            porImprimir: 1,
            saldoPendiente: 0,
            entregasSemana: 0,
            atrasados: 0,
            eliminados: 1,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/pedidos/eliminados/99')) {
        return new Response(JSON.stringify(deletedDetail), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('filtro=ELIMINADOS')) {
        return new Response(
          JSON.stringify({
            content: [
              {
                id: 99,
                numeroPedido: null,
                clienteId: 5,
                clienteDisplay: 'Cliente Eliminado',
                fechaSolicitado: '2026-12-20',
                fechaEstimada: null,
                montoSena: 0,
                montoPagado: 0,
                montoTotal: null,
                saldoPendiente: null,
                medioPago: null,
                estado: 'CANCELADO',
                tieneExcepcion: false,
                cantidadProductos: 1,
              },
            ],
            page: 0,
            size: 10,
            totalElements: 1,
            totalPages: 1,
            first: true,
            last: true,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('/pedidos/paginado')) {
        return new Response(
          JSON.stringify({
            content: [],
            page: 0,
            size: 10,
            totalElements: 0,
            totalPages: 0,
            first: true,
            last: true,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    render(<PedidosView />);

    const eliminadosBtn = await screen.findByRole('button', { name: /Eliminados/i });
    await user.click(eliminadosBtn);

    const row = (await screen.findByText('Cliente Eliminado')).closest('tr') as HTMLElement;
    expect(within(row).getByTitle('Sin número asignado')).toHaveTextContent('—');
    expect(within(row).queryByText(/#\d+/)).not.toBeInTheDocument();

    await user.click(within(row).getByRole('button', { name: 'Retomar pedido' }));

    expect(await screen.findByRole('heading', { name: 'Retomar como nuevo pedido' })).toBeInTheDocument();
    expect(screen.getByText(/Revisá y completá los datos faltantes/i)).toBeInTheDocument();
    expect(screen.getByDisplayValue('Llavero dragón')).toBeInTheDocument();
    expect(screen.getByText('Ningún cliente seleccionado')).toBeInTheDocument();
  });

  it('rejects sub-cent and >2-decimal deposit in PedidoFormView and deduplicates exception notes', async () => {
    const { mergeExceptionNotes } = await import('./pedidoHelpers');
    expect(mergeExceptionNotes('Familiar · Retira hoy', 'familiar')).toBe('Familiar · Retira hoy');
    expect(mergeExceptionNotes('Urgente', 'Amigo')).toBe('Urgente · Amigo');

    const { details } = createPedidosFixture();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        const pagedOrCounts = respondPedidosListOrCounters(url, details);
        if (pagedOrCounts) return pagedOrCounts;
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<PedidosView />);
    await screen.findByText('Nuevo pedido');
    await user.click(screen.getByRole('button', { name: /Nuevo pedido/i }));

    await user.type(screen.getByLabelText('Precio unitario ($)'), '1000');
    await user.click(screen.getByLabelText(/Abonó seña/i));
    const senaInput = screen.getByLabelText(/Seña abonada/i);

    await user.clear(senaInput);
    await user.type(senaInput, '0.004');
    expect(screen.getByText(/hasta 2 decimales/i)).toBeInTheDocument();

    await user.clear(senaInput);
    await user.type(senaInput, '500.123');
    expect(screen.getByText(/hasta 2 decimales/i)).toBeInTheDocument();
  });

  it('does not hijack Enter key on buttons inside Pedidos table rows', async () => {
    const { details } = createPedidosFixture();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (method === 'GET') {
        const pagedOrCounts = respondPedidosListOrCounters(url, details);
        if (pagedOrCounts) return pagedOrCounts;
        if (url === '/api/v1/pedidos/75') {
          return new Response(JSON.stringify(details[75]), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      }
      throw new Error(`Unexpected ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<PedidosView />);
    await waitFor(() => {
      expect(screen.getByText('Carlos Ruiz')).toBeInTheDocument();
    });

    const row = screen.getByText('Carlos Ruiz').closest('tr') as HTMLElement;
    const editarBtn = within(row).getByRole('button', { name: 'Editar' });
    editarBtn.focus();
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('heading', { name: /Editar pedido #75/i })).toBeInTheDocument();
  });
});
