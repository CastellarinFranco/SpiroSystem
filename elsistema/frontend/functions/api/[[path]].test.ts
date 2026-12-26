import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from './[[path]]';

describe('Cloudflare Pages /api proxy function', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 502 JSON when BACKEND_ORIGIN is missing', async () => {
    const res = await onRequest({
      request: new Request('https://spiro.pages.dev/api/v1/auth/status'),
      env: {},
    });

    expect(res.status).toBe(502);
    const body = (await res.json()) as { code: string };
    expect(body.code).toBe('PROXY_MISCONFIGURED');
  });

  it('forwards request, client IP, cookies, and Set-Cookie from backend', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ authEnabled: true, authenticated: true }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Set-Cookie': 'spiro_session=abc; Path=/; HttpOnly; Secure; SameSite=Lax',
        },
      }),
    );

    const res = await onRequest({
      request: new Request('https://spiro.pages.dev/api/v1/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.42',
          Host: 'spiro.pages.dev',
        },
        body: JSON.stringify({ password: 'secret' }),
      }),
      env: { BACKEND_ORIGIN: 'https://spiro-api.koyeb.app/' },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('Set-Cookie')).toContain('spiro_session=abc');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [targetUrl, init] = fetchMock.mock.calls[0];
    expect(targetUrl).toBe('https://spiro-api.koyeb.app/api/v1/auth/login');
    const sentHeaders = init?.headers as Headers;
    expect(sentHeaders.get('CF-Connecting-IP')).toBe('198.51.100.42');
    expect(sentHeaders.get('X-Forwarded-For')).toBe('198.51.100.42');
    expect(sentHeaders.has('host')).toBe(false);
  });
});
