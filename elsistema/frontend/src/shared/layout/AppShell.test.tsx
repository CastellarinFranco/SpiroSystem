import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from './AppShell';

describe('AppShell', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders official brand header, six modules, and connected API badge', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/health')) {
        return new Response(JSON.stringify({ status: 'UP', service: 'spiro-system' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/pedidos')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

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

  it('shows offline badge when health check fails and renders Pedidos, Clientes, Modelos, Trabajos, and placeholders on tab switch', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/health')) {
        throw new Error('Network error');
      }
      if (
        url.includes('/pedidos') ||
        url.includes('/clientes') ||
        url.includes('/modelos') ||
        url.includes('/trabajos-impresion') ||
        url.includes('/reportes/')
      ) {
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

    // Default active tab is Pedidos
    expect(screen.getByRole('heading', { name: 'Pedidos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Nuevo pedido/i })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Clientes' }));
    expect(screen.getByRole('heading', { name: 'Clientes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Nuevo cliente/i })).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre o apodo')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Modelos' }));
    expect(screen.getByRole('heading', { name: 'Modelos 3D' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Nuevo modelo/i })).toBeInTheDocument();
    expect(screen.getByLabelText('Categoría')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Trabajos' }));
    expect(screen.getByRole('heading', { name: 'Cola de trabajos' })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Reportes' }));
    expect(screen.getByRole('heading', { name: 'Reportes' })).toBeInTheDocument();
    expect(screen.getByText('Facturación del período')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Migración' }));
    expect(screen.getByRole('heading', { name: 'Migración' })).toBeInTheDocument();
    expect(screen.getByText(/Base técnica lista/i)).toBeInTheDocument();
  });

  it('shows checking state initially, retries once automatically, and supports manual retry on DOWN', async () => {
    let healthAttempt = 0;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/pedidos')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/health')) {
        healthAttempt += 1;
        if (healthAttempt === 1) {
          throw new Error('Cold start');
        }
        return new Response(JSON.stringify({ status: 'UP', service: 'spiro-system' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    render(<AppShell healthRetryDelayMs={10} />);
    expect(screen.getByText('Verificando API')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('API conectada')).toBeInTheDocument();
    });
    const initialHealthCalls = fetchMock.mock.calls.filter(([input]) =>
      String(input).includes('/health'),
    );
    expect(initialHealthCalls).toHaveLength(2);

    // Respuesta DOWN seguida de click en Reintentar
    let secondAttempt = 0;
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/pedidos')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/health')) {
        secondAttempt += 1;
        const status = secondAttempt <= 2 ? 'DOWN' : 'UP';
        return new Response(JSON.stringify({ status, service: 'spiro-system' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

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
