import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadPdf } from './download';

describe('downloadPdf', () => {
  afterEach(() => vi.restoreAllMocks());

  it('downloads the bytes as an application/pdf file with the given name', async () => {
    let blob: Blob | undefined;
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => {
      blob = b as Blob;
      return 'blob:x';
    });
    URL.revokeObjectURL = vi.fn();
    let name = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      name = this.download;
    });
    downloadPdf('cards.pdf', new Uint8Array([37, 80, 68, 70]));
    expect(name).toBe('cards.pdf');
    expect(blob?.type).toBe('application/pdf');
    expect(blob?.size).toBe(4);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
  });
});
