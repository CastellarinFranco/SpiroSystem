import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shared/api/client';
import { LoginScreen } from './LoginScreen';

describe('LoginScreen', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('renders Spiro brand, toggles password visibility, and calls onLoginSuccess', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue({
      authEnabled: true,
      authenticated: true,
      expiresAt: '2026-12-27T18:00:00Z',
    });
    const onLoginSuccess = vi.fn();

    render(<LoginScreen onSubmitPassword={onSubmit} onLoginSuccess={onLoginSuccess} />);

    expect(screen.getByAltText('Logo de Spiro')).toBeInTheDocument();
    expect(screen.getByText('Acceso al taller')).toBeInTheDocument();

    const input = screen.getByLabelText('Clave de acceso') as HTMLInputElement;
    expect(input.type).toBe('password');

    await user.click(screen.getByRole('button', { name: 'Mostrar clave' }));
    expect(input.type).toBe('text');

    await user.type(input, 'mi-clave-2026');
    await user.click(screen.getByRole('button', { name: 'Ingresar' }));

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledWith('mi-clave-2026');
      expect(onLoginSuccess).toHaveBeenCalled();
    });
  });

  it('displays error message on 401 and locks controls on 429', async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn()
      .mockRejectedValueOnce(new ApiError({ status: 401, code: 'INVALID_CREDENTIALS', message: 'La clave ingresada no es correcta. Te quedan 3 intentos.' }))
      .mockRejectedValueOnce(new ApiError({ status: 429, code: 'TOO_MANY_ATTEMPTS', message: 'Demasiados intentos fallidos. Volvé a intentar en 15 minutos.' }));

    render(<LoginScreen onSubmitPassword={onSubmit} onLoginSuccess={vi.fn()} />);

    const input = screen.getByLabelText('Clave de acceso');
    await user.type(input, 'mal');
    await user.click(screen.getByRole('button', { name: 'Ingresar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Te quedan 3 intentos');

    await user.click(screen.getByRole('button', { name: 'Ingresar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Demasiados intentos fallidos');
    expect(screen.getByLabelText('Clave de acceso')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Acceso bloqueado temporalmente' })).toBeDisabled();
  });

  it('shows cold-start awakening notice if request takes longer than 3 seconds', async () => {
    vi.useFakeTimers();
    let resolveLogin!: (val: { authEnabled: boolean; authenticated: boolean }) => void;
    const onSubmit = vi.fn(
      () =>
        new Promise<{ authEnabled: boolean; authenticated: boolean }>((resolve) => {
          resolveLogin = resolve;
        }),
    );

    render(<LoginScreen onSubmitPassword={onSubmit} onLoginSuccess={vi.fn()} />);

    const input = screen.getByLabelText('Clave de acceso');
    await act(async () => {
      // Simula escritura y envío directo bajo fake timers
      (input as HTMLInputElement).value = 'clave-ok';
      const form = input.closest('form')!;
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(screen.queryByText(/Despertando el servidor/i)).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3100);
    });

    expect(screen.getByText(/Despertando el servidor en la nube/i)).toBeInTheDocument();

    await act(async () => {
      resolveLogin({ authEnabled: true, authenticated: true });
    });
  });
});
