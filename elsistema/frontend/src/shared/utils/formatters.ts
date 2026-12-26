import { ApiError } from '../api/client';

export function formatMoney(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || Number.isNaN(amount)) {
    return 'A cotizar';
  }
  return `$ ${Number(amount).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateShort(isoOrDate: string | null | undefined): string {
  if (!isoOrDate) {
    return '—';
  }
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoOrDate.trim());
  if (dateOnlyMatch) {
    return `${dateOnlyMatch[3]}/${dateOnlyMatch[2]}/${dateOnlyMatch[1]}`;
  }
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoOrDate;
  }
  const day = String(parsed.getDate()).padStart(2, '0');
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const year = parsed.getFullYear();
  return `${day}/${month}/${year}`;
}

export function isValidOptionalHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) {
    return true;
  }
  if (
    /\s/.test(trimmed) ||
    trimmed.includes('\\') ||
    /[<>"'{}|^`]/.test(trimmed) ||
    !/^https?:\/\//i.test(trimmed)
  ) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      Boolean(parsed.hostname) &&
      !parsed.hostname.includes('_')
    );
  } catch {
    return false;
  }
}

export function toSafeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed || !isValidOptionalHttpUrl(trimmed)) {
    return null;
  }
  return trimmed;
}

export function extractHumanErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    if (error.details) {
      const firstDetail = Object.values(error.details).find((value) => value.trim().length > 0);
      if (firstDetail) {
        return firstDetail;
      }
    }
    const clean = error.message.replace(/^HTTP\s+\d+\s*:?\s*/i, '').trim();
    return clean || fallback;
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    if (/failed to fetch|networkerror|load failed/i.test(error.message)) {
      return 'No se pudo conectar con el servidor. Verificá que la API esté activa.';
    }
    return error.message;
  }
  return fallback;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below when Clipboard API is unavailable or blocked.
  }

  if (typeof document === 'undefined' || typeof document.execCommand !== 'function') {
    return false;
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  textarea.style.top = '0';
  document.body.appendChild(textarea);
  try {
    textarea.focus();
    textarea.select();
    return Boolean(document.execCommand('copy'));
  } catch {
    return false;
  } finally {
    document.body.removeChild(textarea);
  }
}

export function normalizeSearchText(value: string | null | undefined): string {
  if (!value) {
    return '';
  }
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}
