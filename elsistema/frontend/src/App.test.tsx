import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

function mockReadyAppFetch(authEnabled: boolean, authenticated: boolean) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    if (url.includes('/auth/status')) {
      return new Response(JSON.stringify({ authEnabled, authenticated }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/auth/logout') && init?.method === 'POST') {
      return new Response(JSON.stringify({ authEnabled: true, authenticated: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/health')) {
      return new Response(JSON.stringify({ status: 'UP', service: 'spiro-system' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('/pedidos/contadores')) {
      return new Response(
        JSON.stringify({
          todos: 0,
          enConsulta: 0,
          porImprimir: 0,
          saldoPendiente: 0,
          entregasSemana: 0,
          atrasados: 0,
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
}

describe('App auth gate', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('enters directly without logout button when authEnabled is false', async () => {
    mockReadyAppFetch(false, true);

    render(<App />);

    expect(await screen.findByText('SPIRO 3D')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cerrar sesión' })).not.toBeInTheDocument();
  });

  it('renders LoginScreen when authEnabled is true and not authenticated', async () => {
    mockReadyAppFetch(true, false);

    render(<App />);

    expect(await screen.findByText('Acceso al taller')).toBeInTheDocument();
  });

  it('renders Cerrar sesión when authenticated and returns to LoginScreen on logout', async () => {
    const user = userEvent.setup();
    mockReadyAppFetch(true, true);

    render(<App />);

    const logoutBtn = await screen.findByRole('button', { name: 'Cerrar sesión' });
    await user.click(logoutBtn);

    await waitFor(() => {
      expect(screen.getByText('Acceso al taller')).toBeInTheDocument();
    });
  });
});
