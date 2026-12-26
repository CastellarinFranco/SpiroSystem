interface PagesEnv {
  BACKEND_ORIGIN?: string;
}

interface PagesContext {
  request: Request;
  env: PagesEnv;
}

const HOP_BY_HOP_HEADERS = new Set([
  'host',
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'content-length',
]);

function resolveBackendOrigin(rawOrigin?: string): URL | null {
  const trimmed = rawOrigin?.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const backendOrigin = resolveBackendOrigin(context.env.BACKEND_ORIGIN);
  if (!backendOrigin) {
    return new Response(
      JSON.stringify({
        status: 502,
        code: 'PROXY_MISCONFIGURED',
        message: 'El proxy de API no tiene configurado BACKEND_ORIGIN.',
      }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }

  const incomingUrl = new URL(context.request.url);
  const baseOrigin = backendOrigin.origin.replace(/\/+$/, '');
  const targetUrl = `${baseOrigin}${incomingUrl.pathname}${incomingUrl.search}`;

  const forwardedHeaders = new Headers();
  context.request.headers.forEach((value, key) => {
    if (!HOP_BY_HOP_HEADERS.has(key.toLowerCase())) {
      forwardedHeaders.set(key, value);
    }
  });

  const cfIp = context.request.headers.get('CF-Connecting-IP');
  if (cfIp && !forwardedHeaders.has('X-Forwarded-For')) {
    forwardedHeaders.set('X-Forwarded-For', cfIp);
  }

  const method = context.request.method.toUpperCase();
  const hasBody = method !== 'GET' && method !== 'HEAD';

  const upstreamResponse = await fetch(targetUrl, {
    method,
    headers: forwardedHeaders,
    body: hasBody ? context.request.body : undefined,
    redirect: 'manual',
  });

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: upstreamResponse.headers,
  });
}
