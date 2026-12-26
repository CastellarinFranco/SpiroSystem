import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BitacoraModeloEntry } from '../modelos/types';
import type { TrabajoImpresion } from './types';
import { TrabajosView } from './TrabajosView';

function createTrabajosFixture() {
  const trabajos: TrabajoImpresion[] = [
    {
      id: 10,
      pedidoProductoId: 101,
      descripcionProducto: 'Dragón Articulado 25cm',
      estadoProducto: 'PENDIENTE_IMPRESION',
      pedidoId: 74,
      numeroPedido: 74,
      estadoPedido: 'PENDIENTE_IMPRESION',
      fechaEstimada: '2026-12-24',
      clienteDisplay: 'Ana Gómez',
      modeloId: 4,
      modeloNombre: 'Dragón Articulado 25cm',
      estado: 'PENDIENTE',
      tipoFilamento: 'PLA Silk Dorado',
      cantidadFilamentoG: 110,
      horasImpresion: 5.5,
      resultadoBitacora: 'BIEN',
      notasTecnicas: 'Brim 6 mm activado.',
      urlFotoResultado: null,
      fechaInicio: null,
      fechaFin: null,
      createdAt: '2026-12-10T10:00:00Z',
      updatedAt: '2026-12-10T10:00:00Z',
    },
    {
      id: 11,
      pedidoProductoId: 102,
      descripcionProducto: 'Mate Imperial Spiro',
      estadoProducto: 'REALIZADO',
      pedidoId: 73,
      numeroPedido: 73,
      estadoPedido: 'REALIZADO',
      fechaEstimada: '2026-12-10',
      clienteDisplay: 'Valentina Torres',
      modeloId: 5,
      modeloNombre: 'Mate Imperial Spiro',
      estado: 'IMPRESO',
      tipoFilamento: 'PLA Negro',
      cantidadFilamentoG: 185,
      horasImpresion: 7.2,
      resultadoBitacora: 'BIEN',
      notasTecnicas: 'Sellado ok.',
      urlFotoResultado: null,
      fechaInicio: '2026-12-09T09:00:00Z',
      fechaFin: '2026-12-09T16:15:00Z',
      createdAt: '2026-12-08T10:00:00Z',
      updatedAt: '2026-12-09T16:15:00Z',
    },
    {
      id: 12,
      pedidoProductoId: 103,
      descripcionProducto: 'Llavero Personalizado',
      estadoProducto: 'PENDIENTE_IMPRESION',
      pedidoId: 76,
      numeroPedido: 76,
      estadoPedido: 'PENDIENTE_IMPRESION',
      fechaEstimada: null,
      clienteDisplay: 'Carlos Ruiz',
      modeloId: null,
      modeloNombre: null,
      estado: 'IMPRIMIENDO',
      tipoFilamento: null,
      cantidadFilamentoG: null,
      horasImpresion: null,
      resultadoBitacora: null,
      notasTecnicas: null,
      urlFotoResultado: null,
      fechaInicio: '2026-12-12T08:00:00Z',
      fechaFin: null,
      createdAt: '2026-12-12T08:00:00Z',
      updatedAt: '2026-12-12T08:00:00Z',
    },
  ];

  const bitacoraByModelo: Record<number, BitacoraModeloEntry[]> = {
    4: [
      {
        trabajoId: 3,
        pedidoId: 60,
        numeroPedido: 60,
        pedidoProductoId: 80,
        descripcionProducto: 'Dragón Articulado 25cm',
        clienteDisplay: 'Lucía Fernández',
        estado: 'IMPRESO',
        resultadoBitacora: 'CON_DETALLES',
        tipoFilamento: 'PLA Silk Dorado',
        cantidadFilamentoG: 108,
        horasImpresion: 5.4,
        notasTecnicas: 'Subir retracción a 1.2 mm en la cola.',
        urlFotoResultado: null,
        fechaInicio: '2026-11-28T10:00:00Z',
        fechaFin: '2026-11-28T15:30:00Z',
        createdAt: '2026-11-28T10:00:00Z',
      },
    ],
    5: [],
  };

  return { trabajos, bitacoraByModelo };
}

describe('TrabajosView', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sorts active jobs before finished jobs, filters by text and state, and runs quick row actions', async () => {
    const { trabajos, bitacoraByModelo } = createTrabajosFixture();

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url === '/api/v1/trabajos-impresion' && method === 'GET') {
        return new Response(JSON.stringify(trabajos), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/trabajos-impresion/10' && method === 'PATCH') {
        const body = JSON.parse(String(init?.body)) as { estado?: TrabajoImpresion['estado'] };
        trabajos[0] = { ...trabajos[0], estado: body.estado ?? trabajos[0].estado };
        return new Response(JSON.stringify(trabajos[0]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/modelos/4/bitacora' && method === 'GET') {
        return new Response(JSON.stringify(bitacoraByModelo[4]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<TrabajosView />);

    await waitFor(() => {
      expect(screen.getByText('#74')).toBeInTheDocument();
    });

    const workspace = screen.getByTestId('trabajos-workspace');
    expect(workspace).not.toHaveClass('spiro-workspace-grid--split');

    // Sorted by operational priority: IMPRIMIENDO (#76), PENDIENTE (#74), IMPRESO (#73)
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('#76');
    expect(rows[1]).toHaveTextContent('#74');
    expect(rows[2]).toHaveTextContent('#73');

    // Filter by state PENDIENTE
    await user.selectOptions(screen.getByLabelText('Estado'), 'PENDIENTE');
    expect(screen.getByText('#74')).toBeInTheDocument();
    expect(screen.queryByText('#73')).not.toBeInTheDocument();
    expect(screen.queryByText('#76')).not.toBeInTheDocument();

    // Clear filters & filter by text
    await user.click(screen.getByRole('button', { name: 'Limpiar filtros' }));
    await user.type(screen.getByLabelText('Buscar'), 'Dragón');
    expect(screen.getByText('#74')).toBeInTheDocument();
    expect(screen.queryByText('#73')).not.toBeInTheDocument();

    // Quick row action Iniciar
    const dragonRow = screen.getByText('#74').closest('tr') as HTMLElement;
    await user.click(within(dragonRow).getByRole('button', { name: 'Iniciar' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/trabajos-impresion/10',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ estado: 'IMPRIMIENDO' }),
        }),
      );
    });
  });

  it('expands detail panel, loads live model bitacora, edits technical log with URL validation, and returns job to PENDIENTE', async () => {
    const { trabajos, bitacoraByModelo } = createTrabajosFixture();

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url === '/api/v1/trabajos-impresion' && method === 'GET') {
        return new Response(JSON.stringify(trabajos), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/modelos/4/bitacora' && method === 'GET') {
        return new Response(JSON.stringify(bitacoraByModelo[4]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/trabajos-impresion/10' && method === 'PATCH') {
        const body = JSON.parse(String(init?.body)) as Partial<TrabajoImpresion>;
        trabajos[0] = { ...trabajos[0], ...body };
        return new Response(JSON.stringify(trabajos[0]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<TrabajosView />);

    await waitFor(() => {
      expect(screen.getByText('#74')).toBeInTheDocument();
    });

    const dragonRow = screen.getByText('#74').closest('tr') as HTMLElement;
    await user.click(dragonRow);

    const workspace = screen.getByTestId('trabajos-workspace');
    await waitFor(() => {
      expect(workspace).toHaveClass('spiro-workspace-grid--split');
    });

    // Live model bitácora loaded
    await waitFor(() => {
      expect(screen.getByText(/Subir retracción a 1.2 mm en la cola/i)).toBeInTheDocument();
    });

    const detailPanel = screen.getByLabelText('Detalle del trabajo');

    // Start printing first so Volver a pendiente becomes enabled
    await user.click(within(detailPanel).getByRole('button', { name: 'Iniciar impresión' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/trabajos-impresion/10',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ estado: 'IMPRIMIENDO' }),
        }),
      );
    });

    // Open technical log modal & test URL validation + save CON_DETALLES (no PROBLEMA_DETECTADO option)
    await user.click(screen.getByRole('button', { name: 'Editar registro' }));
    const techDialog = await screen.findByRole('dialog', { name: /Registro técnico del trabajo/i });

    const fotoInput = within(techDialog).getByLabelText(/URL foto de resultado/i);
    await user.type(fotoInput, 'ftp://invalida');
    await user.click(within(techDialog).getByRole('button', { name: 'Guardar registro' }));
    expect(within(techDialog).getByRole('alert')).toHaveTextContent(/http:\/\//i);

    await user.clear(fotoInput);
    const resultadoSelect = within(techDialog).getByLabelText('Resultado');
    expect(within(resultadoSelect).queryByRole('option', { name: /Problema detectado/i })).not.toBeInTheDocument();
    await user.selectOptions(resultadoSelect, 'CON_DETALLES');
    const notasInput = within(techDialog).getByLabelText('Notas técnicas');
    await user.clear(notasInput);
    await user.type(notasInput, 'Detalle leve en esquina izquierda');
    await user.click(within(techDialog).getByRole('button', { name: 'Guardar registro' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/trabajos-impresion/10',
        expect.objectContaining({
          method: 'PATCH',
          body: expect.stringContaining('"resultadoBitacora":"CON_DETALLES"'),
        }),
      );
    });

    // Return to Pendiente preserving technical log
    await user.click(within(detailPanel).getByRole('button', { name: 'Volver a pendiente' }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/v1/trabajos-impresion/10',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({ estado: 'PENDIENTE' }),
        }),
      );
    });

    // Select unlinked job (#76) -> shows clean unlinked message
    const unlinkedRow = screen.getByText('#76').closest('tr') as HTMLElement;
    await user.click(unlinkedRow);
    expect(
      within(detailPanel).getByText('Este ítem no tiene un modelo de biblioteca vinculado.'),
    ).toBeInTheDocument();

    // Close detail
    await user.click(within(detailPanel).getByRole('button', { name: 'Cerrar detalle' }));
    expect(workspace).not.toHaveClass('spiro-workspace-grid--split');
  });

  it('locks state transitions on ENTREGADO orders while keeping technical log editable', async () => {
    const { trabajos } = createTrabajosFixture();
    trabajos[1] = {
      ...trabajos[1],
      estadoPedido: 'ENTREGADO',
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/v1/trabajos-impresion') {
        return new Response(JSON.stringify(trabajos), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/modelos/5/bitacora') {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    const user = userEvent.setup();
    render(<TrabajosView />);

    await waitFor(() => {
      expect(screen.getByText('#73')).toBeInTheDocument();
    });

    const deliveredRow = screen.getByText('#73').closest('tr') as HTMLElement;
    await user.click(deliveredRow);

    const detailPanel = screen.getByLabelText('Detalle del trabajo');
    expect(within(detailPanel).getByText(/Pedido concluido/i)).toBeInTheDocument();
    expect(within(detailPanel).getByRole('button', { name: 'Volver a pendiente' })).toBeDisabled();
    expect(within(detailPanel).getByRole('button', { name: 'Iniciar impresión' })).toBeDisabled();
    expect(within(detailPanel).getByRole('button', { name: 'Marcar impreso' })).toBeDisabled();
    expect(within(detailPanel).getByRole('button', { name: 'Editar registro' })).toBeEnabled();
  });

  it('defaults null resultadoBitacora to Sin evaluar, clears stale bitacora on switch, and sends explicit clean flags', async () => {
    const { trabajos, bitacoraByModelo } = createTrabajosFixture();
    bitacoraByModelo[4] = [
      {
        ...bitacoraByModelo[4][0],
        resultadoBitacora: null,
      },
    ];

    let resolveModel5: ((res: Response) => void) | null = null;
    let lastPatchBody: Record<string, unknown> | null = null;

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';
      if (url === '/api/v1/trabajos-impresion' && method === 'GET') {
        return new Response(JSON.stringify(trabajos), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/modelos/4/bitacora' && method === 'GET') {
        return new Response(JSON.stringify(bitacoraByModelo[4]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url === '/api/v1/modelos/5/bitacora' && method === 'GET') {
        return await new Promise<Response>((resolve) => {
          resolveModel5 = resolve;
        });
      }
      if (url.startsWith('/api/v1/trabajos-impresion/') && method === 'PATCH') {
        const id = Number(url.split('/').pop());
        lastPatchBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
        const target = trabajos.find((t) => t.id === id) ?? trabajos[0];
        return new Response(JSON.stringify({ ...target, tipoFilamento: null, resultadoBitacora: null }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    });

    const user = userEvent.setup();
    render(<TrabajosView />);

    await waitFor(() => {
      expect(screen.getByText('#74')).toBeInTheDocument();
    });

    // Select #74 (model 4) -> null resultadoBitacora displays 'Sin evaluar'
    await user.click(screen.getByText('#74').closest('tr') as HTMLElement);
    const detailPanel = screen.getByLabelText('Detalle del trabajo');
    expect(await within(detailPanel).findByText('Sin evaluar')).toBeInTheDocument();

    // Edit job #74: clear tipoFilamento, gramos, and set resultado to '' ('Sin evaluar')
    await user.click(within(detailPanel).getByRole('button', { name: 'Editar registro' }));
    const dialog = await screen.findByRole('dialog', { name: /Registro técnico del trabajo/i });
    const resultadoSelect = within(dialog).getByLabelText('Resultado') as HTMLSelectElement;
    expect(within(dialog).getByRole('option', { name: 'Sin evaluar' })).toBeInTheDocument();
    await user.clear(within(dialog).getByLabelText('Filamento'));
    await user.clear(within(dialog).getByLabelText('Gramos (g)'));
    await user.selectOptions(resultadoSelect, '');
    await user.click(within(dialog).getByRole('button', { name: 'Guardar registro' }));

    await waitFor(() => {
      expect(lastPatchBody).not.toBeNull();
    });
    const savedPatch = lastPatchBody as unknown as Record<string, unknown>;
    expect(savedPatch.tipoFilamento).toBe('');
    expect(savedPatch.limpiarCantidadFilamentoG).toBe(true);
    expect(savedPatch.resultadoBitacora).toBeNull();
    expect(savedPatch.limpiarResultadoBitacora).toBe(true);

    // Select #76 (no model, null resultado) -> TrabajoTechModal starts at '' (Sin evaluar), not 'BIEN'
    await user.click(screen.getByText('#76').closest('tr') as HTMLElement);
    await user.click(within(detailPanel).getByRole('button', { name: 'Editar registro' }));
    const dialog76 = await screen.findByRole('dialog', { name: /Registro técnico del trabajo/i });
    expect((within(dialog76).getByLabelText('Resultado') as HTMLSelectElement).value).toBe('');
    await user.click(within(dialog76).getByRole('button', { name: 'Cancelar' }));

    // Re-select #74 then switch to #73 (delayed model 5) -> model 4 bitácora must vanish immediately
    await user.click(screen.getByText('#74').closest('tr') as HTMLElement);
    expect(await within(detailPanel).findByText(/Subir retracción/i)).toBeInTheDocument();
    await user.click(screen.getByText('#73').closest('tr') as HTMLElement);
    expect(within(detailPanel).queryByText(/Subir retracción/i)).not.toBeInTheDocument();

    (resolveModel5 as ((res: Response) => void) | null)?.(
      new Response(JSON.stringify([]), { status: 200, headers: { 'Content-Type': 'application/json' } }),
    );
    expect(
      await within(detailPanel).findByText(/Sin impresiones anteriores registradas/i),
    ).toBeInTheDocument();
  });
});
