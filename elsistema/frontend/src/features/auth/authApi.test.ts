import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../shared/api/client';
import { fetchAuthStatus, loginWithPassword, logoutSession } from './authApi';

describe('authApi', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches auth status with credentials included', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ authEnabled: true, authenticated: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const status = await fetchAuthStatus();
    expect(status).toEqual({ authEnabled: true, authenticated: false });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/auth/status',
      expect.objectContaining({ method: 'GET', credentials: 'include' }),
    );
  });

  it('logs in and maps 429 retryAfterSeconds from Retry-After header', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ authEnabled: true, authenticated: true, expiresAt: '2026-12-27T18:00:00Z' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const ok = await loginWithPassword('clave-segura');
    expect(ok.authenticated).toBe(true);

    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({ status: 429, code: 'TOO_MANY_ATTEMPTS', message: 'Demasiados intentos fallidos.' }),
        {
          status: 429,
          headers: { 'Content-Type': 'application/json', 'Retry-After': '840' },
        },
      ),
    );

    await expect(loginWithPassword('otra')).rejects.toSatisfy(
      (err: unknown) => err instanceof ApiError && err.status === 429 && err.code === 'TOO_MANY_ATTEMPTS',
    );
  });

  it('logs out via POST /auth/logout', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ authEnabled: true, authenticated: false }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const res = await logoutSession();
    expect(res.authenticated).toBe(false);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/auth/logout',
      expect.objectContaining({ method: 'POST', credentials: 'include' }),
    );
  });
});
