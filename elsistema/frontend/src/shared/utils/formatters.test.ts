import { describe, expect, it } from 'vitest';
import { extractHumanErrorMessage, isValidOptionalHttpUrl } from './formatters';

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
