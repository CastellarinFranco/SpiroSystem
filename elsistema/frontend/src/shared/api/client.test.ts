import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest, fetchHealthStatus, resolveApiBaseUrl } from './client';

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

  it('aborts requests when timeoutMs elapses', async () => {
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
    const assertion = expect(pending).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(60);
    await assertion;
  });
});
