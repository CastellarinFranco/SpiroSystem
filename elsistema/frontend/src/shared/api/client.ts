export interface HealthStatus {
  status: string;
  service: string;
}

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

export interface ApiErrorResponse {
  timestamp?: string;
  status: number;
  code: string;
  message: string;
  details?: Record<string, string>;
  confirmationField?: string;
  requiresExceptionConfirmation?: boolean;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, string>;
  readonly confirmationField?: string;
  readonly requiresExceptionConfirmation?: boolean;

  constructor(payload: ApiErrorResponse) {
    super(payload.message);
    this.name = 'ApiError';
    this.status = payload.status;
    this.code = payload.code;
    this.details = payload.details;
    this.confirmationField = payload.confirmationField;
    this.requiresExceptionConfirmation = payload.requiresExceptionConfirmation;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'headers'> {
  headers?: Record<string, string>;
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 10000;
const unauthorizedListeners = new Set<() => void>();

export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized(): void {
  for (const listener of unauthorizedListeners) {
    listener();
  }
}

export function resolveApiBaseUrl(raw?: string): string {
  const trimmed = raw?.trim();
  if (!trimmed) {
    return '/api/v1';
  }
  return trimmed.replace(/\/+$/, '');
}

const API_BASE_URL = resolveApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { signal: externalSignal, timeoutMs = DEFAULT_TIMEOUT_MS, headers, ...rest } = options;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;

  const timeoutController = new AbortController();
  const onExternalAbort = () => timeoutController.abort(externalSignal?.reason);

  if (externalSignal) {
    if (externalSignal.aborted) {
      timeoutController.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  let timedOut = false;
  const timer = globalThis.setTimeout(() => {
    timedOut = true;
    timeoutController.abort(new DOMException('Request timed out', 'AbortError'));
  }, timeoutMs);

  try {
    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
        ...rest,
        credentials: 'include',
        headers: {
          Accept: 'application/json',
          ...(rest.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...headers,
        },
        signal: timeoutController.signal,
      });

      if (response.status === 204) {
        return undefined as T;
      }

      const contentType = response.headers.get('content-type') ?? '';
      const isJson = contentType.toLowerCase().includes('json');

      if (!response.ok) {
        if (response.status === 401 && normalizedPath !== '/auth/login') {
          notifyUnauthorized();
        }
        if (isJson) {
          let errorBody: Partial<ApiErrorResponse> = {};
          try {
            const parsed: unknown = await response.json();
            if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
              errorBody = parsed as Partial<ApiErrorResponse>;
            }
          } catch {
            // Ignora JSON malformado en respuestas de error HTTP y usa fallback HTTP_status
          }
          throw new ApiError({
            ...errorBody,
            status: errorBody.status ?? response.status,
            code: errorBody.code ?? `HTTP_${response.status}`,
            message: errorBody.message ?? `HTTP ${response.status}`,
          });
        }
        throw new ApiError({
          status: response.status,
          code: `HTTP_${response.status}`,
          message: `HTTP ${response.status}`,
        });
      }

      if (!isJson) {
        throw new ApiError({
          status: response.status,
          code: 'INVALID_JSON',
          message: 'La respuesta del servidor no es JSON válido.',
        });
      }

      try {
        return (await response.json()) as T;
      } catch {
        throw new ApiError({
          status: response.status,
          code: 'INVALID_JSON',
          message: 'La respuesta del servidor no pudo interpretarse como JSON válido.',
        });
      }
    } catch (err: unknown) {
      if (timedOut && !externalSignal?.aborted && !(err instanceof ApiError)) {
        throw new ApiError({
          status: 408,
          code: 'REQUEST_TIMEOUT',
          message: 'El servidor tardó demasiado en responder. Intentá nuevamente.',
        });
      }
      throw err;
    }
  } finally {
    globalThis.clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export function fetchHealthStatus(signal?: AbortSignal, timeoutMs = 8000): Promise<HealthStatus> {
  return apiRequest<HealthStatus>('/health', {
    method: 'GET',
    signal,
    timeoutMs,
  });
}
