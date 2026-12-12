import { describe, expect, it } from 'vitest';
import {
  TEMPLATE_FILE_MAX_BYTES,
  TEMPLATE_FILE_TOO_LARGE,
  base64ByteLength,
  templateFileError,
} from './templateFile';

const b64 = (bytes: number) => Buffer.alloc(bytes, 1).toString('base64');

describe('template file limit', () => {
  it('is 700 KB', () => {
    expect(TEMPLATE_FILE_MAX_BYTES).toBe(700 * 1024);
  });

  it('counts decoded bytes, with and without padding', () => {
    for (const n of [1, 2, 3, 4, 100, 267_000]) expect(base64ByteLength(b64(n))).toBe(n);
  });

  it('accepts a file at the limit and refuses one byte over with a plain message', () => {
    expect(templateFileError(b64(TEMPLATE_FILE_MAX_BYTES))).toBeNull();
    expect(templateFileError(b64(TEMPLATE_FILE_MAX_BYTES + 1))).toBe(TEMPLATE_FILE_TOO_LARGE);
    expect(TEMPLATE_FILE_TOO_LARGE).toBe(
      'This file is too large. Template files must be under 700 KB.',
    );
  });
});
