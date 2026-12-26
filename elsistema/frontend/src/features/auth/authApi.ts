import { apiRequest } from '../../shared/api/client';

export interface AuthStatus {
  authEnabled: boolean;
  authenticated: boolean;
  expiresAt?: string;
}

export const AUTH_REQUEST_TIMEOUT_MS = 65000;

export function fetchAuthStatus(signal?: AbortSignal): Promise<AuthStatus> {
  return apiRequest<AuthStatus>('/auth/status', {
    method: 'GET',
    signal,
    timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
  });
}

export function loginWithPassword(password: string, signal?: AbortSignal): Promise<AuthStatus> {
  return apiRequest<AuthStatus>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
    signal,
    timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
  });
}

export function logoutSession(signal?: AbortSignal): Promise<AuthStatus> {
  return apiRequest<AuthStatus>('/auth/logout', {
    method: 'POST',
    signal,
    timeoutMs: AUTH_REQUEST_TIMEOUT_MS,
  });
}
