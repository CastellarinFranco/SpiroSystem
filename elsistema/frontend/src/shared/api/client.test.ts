import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest, fetchHealthStatus, onUnauthorized, resolveApiBaseUrl } from './client';

describe('API client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('normalizes empty, whitespace, and trailing-slash base URLs', () => {
    expect(resolveApiBaseUrl(undefined)).toBe('/api/v1');
    expect(resolveApiBaseUrl('')).toBe('/api/v1');
    expect(resolveApiBaseUrl('   ')).toBe('/api/v1');
    expect(resolveApiBaseUrl('http://localhost:8080/api/v1///')).toBe('http://localhost:8080/api/v1');
  });

  it('parses JSON 200 responses and handles 204 No Content without JSON parsing', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 'UP', service: 'spiro-system' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const health = await fetchHealthStatus();
    expect(health).toEqual({ status: 'UP', service: 'spiro-system' });

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const empty = await apiRequest<void>('/pedidos/1', { method: 'DELETE' });
    expect(empty).toBeUndefined();
  });

  it('throws typed ApiError on 422 business rule payload and rejects non-JSON HTML responses', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          timestamp: '2026-12-11T17:00:00Z',
          status: 422,
          code: 'RN-PE-03',
          message: 'La sena es menor al 50%',
          confirmationField: 'excepcionSena',
          requiresExceptionConfirmation: true,
        }),
        {
          status: 422,
          headers: { 'Content-Type': 'application/json' },
        },
      ),
    );

    await expect(apiRequest('/pedidos', { method: 'POST', body: '{}' })).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ApiError &&
        err.status === 422 &&
        err.code === 'RN-PE-03' &&
        err.confirmationField === 'excepcionSena' &&
        err.requiresExceptionConfirmation === true,
    );

    fetchMock.mockResolvedValueOnce(
      new Response('<!doctype html><html></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      }),
    );

    await expect(fetchHealthStatus()).rejects.toThrow(/JSON/i);
  });

  it('throws REQUEST_TIMEOUT ApiError on timeoutMs while preserving caller AbortError', async () => {
    vi.useFakeTimers();
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('The operation was aborted.', 'AbortError'));
          });
        }),
    );

    const pending = fetchHealthStatus(undefined, 50);
    const assertion = expect(pending).rejects.toSatisfy(
      (err: unknown) =>
        err instanceof ApiError && err.status === 408 && err.code === 'REQUEST_TIMEOUT',
    );
    await Promise.all([assertion, vi.advanceTimersByTimeAsync(60)]);

    const callerController = new AbortController();
    const abortedReq = fetchHealthStatus(callerController.signal, 5000);
    callerController.abort();
    await expect(abortedReq).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('handles malformed JSON safely on both HTTP errors and 2xx responses', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    fetchMock.mockResolvedValueOnce(
      new Response('{corrupt-json', {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(fetchHealthStatus()).rejects.toSatisfy(
      (err: unknown) => err instanceof ApiError && err.status === 502 && err.code === 'HTTP_502',
    );

    fetchMock.mockResolvedValueOnce(
      new Response('{corrupt-json', {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(fetchHealthStatus()).rejects.toSatisfy(
      (err: unknown) => err instanceof ApiError && err.status === 200 && err.code === 'INVALID_JSON',
    );
  });

  it('sends credentials include and notifies onUnauthorized on 401 except /auth/login', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    const listener = vi.fn();
    const unsubscribe = onUnauthorized(listener);

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 401, code: 'INVALID_CREDENTIALS', message: 'Mal' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(apiRequest('/auth/login', { method: 'POST', body: '{}' })).rejects.toThrow('Mal');
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/v1/auth/login',
      expect.objectContaining({ credentials: 'include' }),
    );
    expect(listener).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 401, code: 'UNAUTHORIZED', message: 'Expirada' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await expect(apiRequest('/pedidos')).rejects.toThrow('Expirada');
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });
});
