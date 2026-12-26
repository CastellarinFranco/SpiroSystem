import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyTextToClipboard, extractHumanErrorMessage, isValidOptionalHttpUrl } from './formatters';

describe('isValidOptionalHttpUrl', () => {
  it('accepts empty values and valid HTTP/HTTPS URLs matching Java URI.create', () => {
    expect(isValidOptionalHttpUrl('')).toBe(true);
    expect(isValidOptionalHttpUrl('   ')).toBe(true);
    expect(isValidOptionalHttpUrl('https://makerworld.com/en/models/123?tab=files#top')).toBe(true);
    expect(isValidOptionalHttpUrl('http://localhost:8080/api/v1/health')).toBe(true);
  });

  it('rejects non-HTTP schemes, missing authority, underscores in host, whitespace, backslashes, and illegal RFC-2396 chars', () => {
    expect(isValidOptionalHttpUrl('ftp://example.com/model.stl')).toBe(false);
    expect(isValidOptionalHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isValidOptionalHttpUrl('https:example.com/path')).toBe(false);
    expect(isValidOptionalHttpUrl('https://mi_sitio.com/modelo')).toBe(false);
    expect(isValidOptionalHttpUrl('https://example.com/con espacio')).toBe(false);
    expect(isValidOptionalHttpUrl('https://example.com\\ruta')).toBe(false);
    expect(isValidOptionalHttpUrl('https://example.com/{bad}')).toBe(false);
  });

  it('translates raw English network fetch failures into friendly Spanish messages', () => {
    const msg = extractHumanErrorMessage(new TypeError('Failed to fetch'), 'Error genérico');
    expect(msg).not.toMatch(/Failed to fetch/i);
    expect(msg).toMatch(/conectar|servidor/i);
  });
});

describe('copyTextToClipboard', () => {
  const originalClipboard = navigator.clipboard;
  const originalExecCommand = document.execCommand;

  afterEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
      configurable: true,
    });
    Object.defineProperty(document, 'execCommand', {
      value: originalExecCommand,
      configurable: true,
      writable: true,
    });
    vi.restoreAllMocks();
  });

  it('falls back to execCommand when navigator.clipboard is unavailable', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });
    const execMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', {
      value: execMock,
      configurable: true,
      writable: true,
    });

    await expect(copyTextToClipboard('C:\\STL\\dragon.stl')).resolves.toBe(true);
    expect(execMock).toHaveBeenCalledWith('copy');
  });

  it('returns false when both clipboard API and execCommand fail', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });
    const execMock = vi.fn().mockReturnValue(false);
    Object.defineProperty(document, 'execCommand', {
      value: execMock,
      configurable: true,
      writable: true,
    });

    await expect(copyTextToClipboard('ruta')).resolves.toBe(false);
    expect(execMock).toHaveBeenCalledWith('copy');
  });
});
