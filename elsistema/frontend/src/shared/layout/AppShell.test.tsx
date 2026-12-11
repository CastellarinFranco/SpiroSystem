import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from './AppShell';

describe('AppShell', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders official brand header, six modules, and connected API badge', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ status: 'UP', service: 'spiro-system' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(<AppShell />);

    expect(screen.getByAltText('Logo de Spiro')).toBeInTheDocument();
    expect(screen.getByText('SpiroSystem')).toBeInTheDocument();

    for (const label of ['Pedidos', 'Clientes', 'Modelos', 'Trabajos', 'Reportes', 'Migración']) {
      expect(screen.getByRole('tab', { name: label })).toBeInTheDocument();
    }

    await waitFor(() => {
      expect(screen.getByText('API conectada')).toBeInTheDocument();
    });
  });

  it('shows offline badge when health check fails and renders Clientes and Modelos modules on tab switch', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/health')) {
        throw new Error('Network error');
      }
      if (url.includes('/clientes')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/modelos')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    const user = userEvent.setup();

    render(<AppShell healthRetryDelayMs={10} />);

    await waitFor(() => {
      expect(screen.getByText('API sin conexión')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('tab', { name: 'Clientes' }));
    expect(screen.getByRole('heading', { name: 'Clientes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Nuevo cliente/i })).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre o apodo')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Modelos' }));
    expect(screen.getByRole('heading', { name: 'Modelos 3D' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Nuevo modelo/i })).toBeInTheDocument();
    expect(screen.getByLabelText('Categoría')).toBeInTheDocument();
  });

  it('shows checking state initially, retries once automatically, and supports manual retry on DOWN', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    // 1er intento falla, reintento automatico recupera
    fetchMock
      .mockRejectedValueOnce(new Error('Cold start'))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 'UP', service: 'spiro-system' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    render(<AppShell healthRetryDelayMs={10} />);
    expect(screen.getByText('Verificando API')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('API conectada')).toBeInTheDocument();
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Respuesta DOWN seguida de click en Reintentar
    fetchMock.mockReset();
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 'DOWN', service: 'spiro-system' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 'DOWN', service: 'spiro-system' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 'UP', service: 'spiro-system' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const user = userEvent.setup();
    render(<AppShell healthRetryDelayMs={10} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => {
      expect(screen.getAllByText('API conectada')).toHaveLength(2);
    });
  });
});
