import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  ClienteFrecuente,
  ModeloMasVendido,
  PendienteImpresionItem,
  SaldoPendientePedido,
} from './types';
import { ReportesView } from './ReportesView';

const CLIENTES_FIXTURE: ClienteFrecuente[] = [
  {
    clienteId: 1,
    clienteDisplay: 'Ana Gómez',
    whatsapp: '+54 9 351 444-5555',
    instagram: '@anita.3d',
    cantidadPedidos: 5,
    montoTotalFacturado: 84000,
    montoTotalPagado: 74000,
    ultimoPedido: '2026-12-10',
  },
  {
    clienteId: 2,
    clienteDisplay: 'Valentina Torres',
    whatsapp: null,
    instagram: '@valen.torres',
    cantidadPedidos: 3,
    montoTotalFacturado: 42000,
    montoTotalPagado: 42000,
    ultimoPedido: '2026-12-08',
  },
];

const MODELOS_FIXTURE: ModeloMasVendido[] = [
  {
    modeloId: 4,
    nombre: 'Dragón Articulado 25cm',
    categoria: 'Decoración',
    unidadesVendidas: 11,
    cantidadPedidos: 7,
    ingresosGenerados: 165000,
  },
];

const PENDIENTES_FIXTURE: PendienteImpresionItem[] = [
  {
    pedidoProductoId: 101,
    pedidoId: 71,
    numeroPedido: 71,
    clienteId: 9,
    clienteDisplay: 'Sofía Méndez',
    modeloId: 8,
    modeloNombre: 'Organizador Modular',
    descripcionProducto: 'Organizador Escritorio Modular',
    cantidad: 2,
    estadoProducto: 'IMPRIMIENDO',
    fechaEstimada: '2026-12-09',
    atrasado: true,
  },
  {
    pedidoProductoId: 102,
    pedidoId: 74,
    numeroPedido: 74,
    clienteId: 1,
    clienteDisplay: 'Ana Gómez',
    modeloId: 4,
    modeloNombre: 'Dragón Articulado 25cm',
    descripcionProducto: 'Dragón Articulado 25cm',
    cantidad: 1,
    estadoProducto: 'PENDIENTE_IMPRESION',
    fechaEstimada: '2026-12-24',
    atrasado: false,
  },
];

const SALDOS_FIXTURE: SaldoPendientePedido[] = [
  {
    pedidoId: 69,
    numeroPedido: 69,
    clienteId: 5,
    clienteDisplay: 'Tío Marcos',
    estado: 'ENTREGADO',
    fechaSolicitado: '2026-11-20',
    fechaEstimada: '2026-12-04',
    montoTotal: 18000,
    montoPagado: 0,
    saldoPendiente: 18000,
    aCotizar: false,
    excepcionEntrega: true,
    notasExcepcion: 'Familiar, paga a fin de mes',
  },
  {
    pedidoId: 75,
    numeroPedido: 75,
    clienteId: 3,
    clienteDisplay: 'Carlos Ruiz',
    estado: 'SOLICITADO',
    fechaSolicitado: '2026-12-11',
    fechaEstimada: null,
    montoTotal: null,
    montoPagado: 0,
    saldoPendiente: null,
    aCotizar: true,
    excepcionEntrega: false,
    notasExcepcion: null,
  },
];

describe('ReportesView', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads all 4 reports on mount, shows KPIs, validates date ranges, and switches tabs', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('/api/v1/reportes/clientes-frecuentes')) {
        return new Response(JSON.stringify(CLIENTES_FIXTURE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.startsWith('/api/v1/reportes/modelos-mas-vendidos')) {
        return new Response(JSON.stringify(MODELOS_FIXTURE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/reportes/pendientes-impresion') {
        return new Response(JSON.stringify(PENDIENTES_FIXTURE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/reportes/saldos-pendientes') {
        return new Response(JSON.stringify(SALDOS_FIXTURE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const user = userEvent.setup();
    render(<ReportesView />);

    await waitFor(() => {
      expect(screen.getByText('Ana Gómez')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: 'Este año' })).toHaveClass('spiro-btn--preset-active');
    expect(screen.getByTestId('kpi-facturacion')).toHaveTextContent('$ 126.000,00');
    expect(screen.getByTestId('kpi-saldos')).toHaveTextContent('$ 18.000,00');
    expect(screen.getByTestId('kpi-pendientes')).toHaveTextContent('2');
    expect(screen.getByTestId('kpi-atrasados')).toHaveTextContent('1');

    // Preset "Todo el histórico" triggers commercial re-fetch without date params
    await user.click(screen.getByRole('button', { name: 'Todo el histórico' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/reportes/clientes-frecuentes',
        expect.objectContaining({ method: 'GET' }),
      );
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/reportes/modelos-mas-vendidos',
        expect.objectContaining({ method: 'GET' }),
      );
    });

    // Set Hasta first (valid), then set Desde > Hasta -> blocks API call and shows inline alert
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-01' } });
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/reportes/clientes-frecuentes?fechaHasta=2026-12-01',
        expect.objectContaining({ method: 'GET' }),
      );
    });
    const callsBeforeInvalid = fetchMock.mock.calls.length;
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-20' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/posterior/i);
    expect(fetchMock.mock.calls.length).toBe(callsBeforeInvalid);
    expect(screen.queryByText('Ana Gómez')).not.toBeInTheDocument();

    // Restore valid Desde so Modelos tab renders cleanly
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-11-01' } });
    await waitFor(() => {
      expect(screen.getByText('Ana Gómez')).toBeInTheDocument();
    });

    // Tab: Modelos más vendidos
    await user.click(screen.getByRole('tab', { name: /Modelos más vendidos/i }));
    expect(screen.getByText('Dragón Articulado 25cm')).toBeInTheDocument();

    // Tab: Pendientes de impresión (hides date filter card, shows Atrasado badge)
    await user.click(screen.getByRole('tab', { name: /Pendientes de impresión/i }));
    expect(screen.queryByLabelText('Filtro por período')).not.toBeInTheDocument();
    expect(screen.getByText('Organizador Escritorio Modular')).toBeInTheDocument();
    expect(screen.getByText('Atrasado')).toBeInTheDocument();

    // Tab: Saldos pendientes (shows A cotizar and Excepción aplicada)
    await user.click(screen.getByRole('tab', { name: /Saldos pendientes/i }));
    expect(screen.getByText('Tío Marcos')).toBeInTheDocument();
    expect(screen.getByText('Excepción aplicada')).toBeInTheDocument();
    expect(screen.getAllByText('A cotizar').length).toBeGreaterThanOrEqual(1);
  });

  it('shows error state with Reintentar and recovers on retry', async () => {
    let failOnce = true;
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      if (failOnce) {
        throw new Error('Network error');
      }
      const url = String(input);
      if (url.includes('/reportes/')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const user = userEvent.setup();
    render(<ReportesView />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    });

    failOnce = false;
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    await waitFor(() => {
      expect(screen.getByText(/Sin clientes registrados en este período/i)).toBeInTheDocument();
    });
  });

  it('keeps operational tabs working when commercial endpoints fail, clears error on date change, and shows commercial skeleton while loading', async () => {
    let failCommercial = true;
    let resolveDelayedCommercial: ((res: Response) => void) | null = null;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/reportes/pendientes-impresion') {
        return new Response(JSON.stringify(PENDIENTES_FIXTURE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/reportes/saldos-pendientes') {
        return new Response(JSON.stringify(SALDOS_FIXTURE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.startsWith('/api/v1/reportes/clientes-frecuentes')) {
        if (failCommercial) {
          throw new Error('Commercial timeout');
        }
        if (url === '/api/v1/reportes/clientes-frecuentes') {
          return await new Promise<Response>((resolve) => {
            resolveDelayedCommercial = resolve;
          });
        }
        return new Response(JSON.stringify(CLIENTES_FIXTURE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.startsWith('/api/v1/reportes/modelos-mas-vendidos')) {
        if (failCommercial) {
          throw new Error('Commercial timeout');
        }
        return new Response(JSON.stringify(MODELOS_FIXTURE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const user = userEvent.setup();
    render(<ReportesView />);

    await waitFor(() => {
      expect(screen.getByText(/Commercial timeout/i)).toBeInTheDocument();
    });

    // Operational tabs must still render data cleanly despite commercial error
    await user.click(screen.getByRole('tab', { name: /Pendientes de impresión/i }));
    expect(screen.queryByText(/Commercial timeout/i)).not.toBeInTheDocument();
    expect(screen.getByText('Organizador Escritorio Modular')).toBeInTheDocument();

    // Switch back to Clientes and change preset -> clears commercial error & displays loading skeleton
    await user.click(screen.getByRole('tab', { name: /Clientes frecuentes/i }));
    failCommercial = false;
    await user.click(screen.getByRole('button', { name: 'Todo el histórico' }));

    expect(screen.queryByText(/Commercial timeout/i)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Cargando reportes...')).toBeInTheDocument();

    (resolveDelayedCommercial as ((res: Response) => void) | null)?.(
      new Response(JSON.stringify(CLIENTES_FIXTURE), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await waitFor(() => {
      expect(screen.getByText('Ana Gómez')).toBeInTheDocument();
    });
  });

  it('renders Clientes que más pagaron ranked by montoTotalPagado descending and excludes zero payers', async () => {
    const customClientes: ClienteFrecuente[] = [
      {
        clienteId: 10,
        clienteDisplay: 'Tía Sandra',
        whatsapp: null,
        instagram: '@tiasandra',
        cantidadPedidos: 5,
        montoTotalFacturado: 80000,
        montoTotalPagado: 50000,
        ultimoPedido: '2026-12-12',
      },
      {
        clienteId: 11,
        clienteDisplay: 'Santi',
        whatsapp: '+54 9 351 111-2222',
        instagram: null,
        cantidadPedidos: 2,
        montoTotalFacturado: 95000,
        montoTotalPagado: 95000,
        ultimoPedido: '2026-12-10',
      },
      {
        clienteId: 12,
        clienteDisplay: 'Cliente Sin Pago',
        whatsapp: null,
        instagram: null,
        cantidadPedidos: 1,
        montoTotalFacturado: 15000,
        montoTotalPagado: 0,
        ultimoPedido: '2026-12-09',
      },
    ];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('/api/v1/reportes/clientes-frecuentes')) {
        return new Response(JSON.stringify(customClientes), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.startsWith('/api/v1/reportes/modelos-mas-vendidos')) {
        return new Response(JSON.stringify(MODELOS_FIXTURE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/reportes/pendientes-impresion') {
        return new Response(JSON.stringify(PENDIENTES_FIXTURE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/reportes/saldos-pendientes') {
        return new Response(JSON.stringify(SALDOS_FIXTURE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const user = userEvent.setup();
    render(<ReportesView />);

    await waitFor(() => {
      expect(screen.getByText('Tía Sandra')).toBeInTheDocument();
    });

    const pagosTab = screen.getByRole('tab', { name: /Clientes que más pagaron/i });
    expect(within(pagosTab).getByText('2')).toBeInTheDocument();

    await user.click(pagosTab);

    expect(screen.getByLabelText('Filtro por período')).toBeInTheDocument();
    const section = screen.getByRole('region', { name: 'Clientes que más pagaron' });
    const rows = within(section).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);

    expect(within(rows[0]).getByText('1')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Santi')).toBeInTheDocument();
    expect(within(rows[0]).getAllByText('$ 95.000,00').length).toBeGreaterThanOrEqual(1);
    expect(rows[0].querySelector('.spiro-bar-fill')).toHaveStyle({ width: '100%' });

    expect(within(rows[1]).getByText('2')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Tía Sandra')).toBeInTheDocument();
    expect(within(rows[1]).getByText('$ 50.000,00')).toBeInTheDocument();
    expect(rows[1].querySelector('.spiro-bar-fill')).toHaveStyle({ width: '53%' });

    expect(within(section).queryByText('Cliente Sin Pago')).not.toBeInTheDocument();
  });

  it('applies tie-breakers, empty state for zero payers, and hides table on invalid date range for Clientes que más pagaron', async () => {
    const tieClientes: ClienteFrecuente[] = [
      {
        clienteId: 20,
        clienteDisplay: 'Bruno',
        whatsapp: null,
        instagram: null,
        cantidadPedidos: 3,
        montoTotalFacturado: 50000,
        montoTotalPagado: 40000,
        ultimoPedido: '2026-12-01',
      },
      {
        clienteId: 21,
        clienteDisplay: 'Carla',
        whatsapp: null,
        instagram: null,
        cantidadPedidos: 4,
        montoTotalFacturado: 60000,
        montoTotalPagado: 40000,
        ultimoPedido: '2026-12-02',
      },
      {
        clienteId: 22,
        clienteDisplay: 'alicia',
        whatsapp: null,
        instagram: null,
        cantidadPedidos: 3,
        montoTotalFacturado: 50000,
        montoTotalPagado: 40000,
        ultimoPedido: '2026-12-03',
      },
      {
        clienteId: 23,
        clienteDisplay: 'Diego',
        whatsapp: null,
        instagram: null,
        cantidadPedidos: 5,
        montoTotalFacturado: 50000,
        montoTotalPagado: 40000,
        ultimoPedido: '2026-12-04',
      },
    ];

    let returnZeroPayers = false;

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('/api/v1/reportes/clientes-frecuentes')) {
        const data = returnZeroPayers
          ? [
              {
                clienteId: 99,
                clienteDisplay: 'Solo Fiado',
                whatsapp: null,
                instagram: null,
                cantidadPedidos: 2,
                montoTotalFacturado: 20000,
                montoTotalPagado: 0,
                ultimoPedido: '2026-12-05',
              },
            ]
          : tieClientes;
        return new Response(JSON.stringify(data), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.startsWith('/api/v1/reportes/modelos-mas-vendidos')) {
        return new Response(JSON.stringify(MODELOS_FIXTURE), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/reportes/pendientes-impresion') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/reportes/saldos-pendientes') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const user = userEvent.setup();
    render(<ReportesView />);

    await waitFor(() => {
      expect(screen.getByText('Bruno')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('tab', { name: /Clientes que más pagaron/i }));

    const section = screen.getByRole('region', { name: 'Clientes que más pagaron' });
    const rows = within(section).getAllByRole('row').slice(1);
    expect(rows.map((r) => within(r).getByText(/Carla|Diego|alicia|Bruno/).textContent)).toEqual([
      'Carla',
      'Diego',
      'alicia',
      'Bruno',
    ]);

    returnZeroPayers = true;
    await user.click(screen.getByRole('button', { name: 'Todo el histórico' }));

    await waitFor(() => {
      expect(screen.getByText('Sin pagos registrados en este período')).toBeInTheDocument();
    });

    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2026-12-01' } });
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/reportes/clientes-frecuentes?fechaHasta=2026-12-01',
        expect.objectContaining({ method: 'GET' }),
      );
      expect(screen.getByText('Sin pagos registrados en este período')).toBeInTheDocument();
    });
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-20' } });

    expect(screen.getByRole('alert')).toHaveTextContent(/posterior/i);
    expect(screen.queryByRole('region', { name: 'Clientes que más pagaron' })).not.toBeInTheDocument();
  });

  describe('client drill-down', () => {
    const json = (body: unknown) =>
      new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });

    function mockDrillDownApi() {
      return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
        const url = String(input);
        if (url.startsWith('/api/v1/reportes/clientes-frecuentes')) return json(CLIENTES_FIXTURE);
        if (url.startsWith('/api/v1/reportes/modelos-mas-vendidos')) return json(MODELOS_FIXTURE);
        if (url === '/api/v1/reportes/pendientes-impresion') return json([]);
        if (url === '/api/v1/reportes/saldos-pendientes') return json([]);
        if (url === '/api/v1/clientes/1') {
          return json({
            id: 1,
            nombreCompleto: 'Ana Gómez',
            apodo: 'Anita',
            whatsapp: '+54 9 351 444-5555',
            instagram: '@anita.3d',
            notas: 'Prefiere colores mate',
            cantidadPedidos: 1,
            totalGastado: 20000,
            createdAt: '2026-12-10T10:00:00Z',
            updatedAt: '2026-12-10T10:00:00Z',
          });
        }
        if (url === '/api/v1/pedidos?clienteId=1') {
          return json([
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
          return json({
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
        if (url === '/api/v1/pedidos/74/pagos') return json([]);
        throw new Error(`Unexpected URL: ${url}`);
      });
    }

    it('opens the client detail from Clientes frecuentes with KPIs, notes, orders and order detail on top', async () => {
      const fetchMock = mockDrillDownApi();
      const user = userEvent.setup();
      render(<ReportesView />);

      await user.click(await screen.findByText('Ana Gómez'));

      const clientDialog = await screen.findByRole('dialog', { name: 'Ana Gómez' });
      expect(await within(clientDialog).findByText('#74')).toBeInTheDocument();
      expect(within(clientDialog).getByText('Pedidos realizados')).toBeInTheDocument();
      expect(within(clientDialog).getByText('Total histórico')).toBeInTheDocument();
      expect(within(clientDialog).getByText('Total histórico').nextElementSibling).toHaveTextContent(
        '$ 20.000,00',
      );
      expect(within(clientDialog).getByText('Prefiere colores mate')).toBeInTheDocument();
      expect(within(clientDialog).getByText(/Apodo: Anita/)).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledWith('/api/v1/clientes/1', expect.anything());
      expect(fetchMock).toHaveBeenCalledWith('/api/v1/pedidos?clienteId=1', expect.anything());

      await user.click(within(clientDialog).getByText('#74').closest('tr') as HTMLElement);
      const orderDialog = await screen.findByRole('dialog', { name: 'Pedido #74' });
      expect(await within(orderDialog).findByText('Dragón Articulado 25cm')).toBeInTheDocument();

      await user.click(within(orderDialog).getByText('Cerrar'));
      expect(screen.queryByRole('dialog', { name: 'Pedido #74' })).not.toBeInTheDocument();
      expect(screen.getByRole('dialog', { name: 'Ana Gómez' })).toBeInTheDocument();

      await user.click(within(screen.getByRole('dialog', { name: 'Ana Gómez' })).getByText('Cerrar'));
      expect(screen.queryByRole('dialog', { name: 'Ana Gómez' })).not.toBeInTheDocument();
    });

    it('opens the client detail from Clientes que más pagaron and shows load errors inline', async () => {
      mockDrillDownApi();
      const user = userEvent.setup();
      render(<ReportesView />);

      await screen.findByText('Ana Gómez');
      await user.click(screen.getByRole('tab', { name: /Clientes que más pagaron/i }));
      const section = screen.getByRole('region', { name: 'Clientes que más pagaron' });
      await user.click(within(section).getByText('Ana Gómez'));

      const dialog = await screen.findByRole('dialog', { name: 'Ana Gómez' });
      expect(await within(dialog).findByText('#74')).toBeInTheDocument();
      await user.click(within(dialog).getByText('Cerrar'));

      // Second client has no mocked detail endpoint -> inline error, no crash
      await user.click(within(section).getByText('Valentina Torres'));
      const errorDialog = await screen.findByRole('dialog', { name: 'Valentina Torres' });
      expect(await within(errorDialog).findByRole('alert')).toBeInTheDocument();
    });
  });
});
