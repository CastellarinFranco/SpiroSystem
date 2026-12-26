import { afterEach, describe, expect, it, vi } from 'vitest';
import worker from './index';

describe('Cloudflare Worker entrypoint', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('delegates /api/* requests to the backend proxy', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ status: 'UP' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    const assetsFetch = vi.fn();

    const res = await worker.fetch(new Request('https://spiro.workers.dev/api/v1/health'), {
      BACKEND_ORIGIN: 'https://spiro-backend.onrender.com',
      ASSETS: { fetch: assetsFetch },
    });

    expect(res.status).toBe(200);
    expect(assetsFetch).not.toHaveBeenCalled();
  });

  it('serves static assets for non-API routes', async () => {
    const assetsFetch = vi.fn().mockResolvedValueOnce(new Response('<html></html>', { status: 200 }));

    const res = await worker.fetch(new Request('https://spiro.workers.dev/'), {
      BACKEND_ORIGIN: 'https://spiro-backend.onrender.com',
      ASSETS: { fetch: assetsFetch },
    });

    expect(res.status).toBe(200);
    expect(assetsFetch).toHaveBeenCalledTimes(1);
  });
});
