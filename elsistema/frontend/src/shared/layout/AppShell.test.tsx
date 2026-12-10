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

  it('shows offline badge when health check fails and switches workspace tabs', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network error'));
    const user = userEvent.setup();

    render(<AppShell />);

    await waitFor(() => {
      expect(screen.getByText('API sin conexión')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('tab', { name: 'Clientes' }));
    expect(screen.getByRole('heading', { name: /Clientes/i })).toBeInTheDocument();
  });
});
