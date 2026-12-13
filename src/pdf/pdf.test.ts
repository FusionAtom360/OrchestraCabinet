// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { GOLD, NAVY, PAGE_SIZES } from './brand';
import { createPdf, savePdf } from './document';
import { embedBrandFonts } from './fonts';
import { fitFontSize, wrapText } from './text';
import { drawTable } from './table';
import { embedRasterImage, parseSvgLogo } from './logo';
import { listEmbeddedFonts } from './inspect';
import { renderSamplePdf } from './sample';
import { expectGolden, extractPdfText, loadBrandFontFiles, loadLogoSvg } from './goldenHarness';

describe('brand and page sizes', () => {
  it('uses the brand colors', () => {
    expect(NAVY).toEqual({ type: 'RGB', red: 12 / 255, green: 35 / 255, blue: 64 / 255 });
    expect(GOLD).toEqual({ type: 'RGB', red: 218 / 255, green: 170 / 255, blue: 0 });
  });
  it('has letter, half-letter and tabloid in points', () => {
    expect(PAGE_SIZES.letter).toEqual([612, 792]);
    expect(PAGE_SIZES['half-letter']).toEqual([396, 612]);
    expect(PAGE_SIZES.tabloid).toEqual([792, 1224]);
  });
});

describe('deterministic output', () => {
  it('renders a sample page twice to identical bytes', async () => {
    const files = loadBrandFontFiles();
    const logo = loadLogoSvg();
    const a = await renderSamplePdf(files, logo);
    const b = await renderSamplePdf(files, logo);
    expect(a.length).toBeGreaterThan(1000);
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });

  it('writes fixed metadata dates', async () => {
    const bytes = await renderSamplePdf(loadBrandFontFiles(), loadLogoSvg());
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    expect(doc.getCreationDate()?.toISOString()).toBe('2000-01-01T00:00:00.000Z');
    expect(doc.getModificationDate()?.toISOString()).toBe('2000-01-01T00:00:00.000Z');
  });
});

describe('fonts', () => {
  it('embeds Roboto and Crimson Text, found by parsing the PDF', async () => {
    const bytes = await renderSamplePdf(loadBrandFontFiles(), loadLogoSvg());
    const fonts = await listEmbeddedFonts(bytes);
    const names = fonts.map((f) => f.name);
    expect(names.some((n) => n.includes('Roboto'))).toBe(true);
    expect(names.some((n) => n.includes('CrimsonText'))).toBe(true);
    expect(fonts.every((f) => f.embedded)).toBe(true);
  });

  it('lists a standard (unembedded) font as not embedded', async () => {
    const doc = await createPdf();
    const page = doc.addPage();
    page.drawText('x', { font: await doc.embedFont('Helvetica') });
    const fonts = await listEmbeddedFonts(await savePdf(doc));
    expect(fonts.some((f) => !f.embedded)).toBe(true);
  });
});

describe('text fitting', () => {
  it('keeps the maximum size when the text fits and shrinks it when it does not', async () => {
    const doc = await createPdf();
    const fonts = await embedBrandFonts(doc, loadBrandFontFiles());
    expect(fitFontSize(fonts.crimson, 'Ann Lee', 400, 42)).toBe(42);
    const long = 'Alexandria Bartholomew-Featherstonehaugh III';
    const size = fitFontSize(fonts.crimson, long, 250, 42);
    expect(size).toBeLessThan(42);
    expect(fonts.crimson.widthOfTextAtSize(long, size)).toBeLessThanOrEqual(250);
  });

  it('never goes below the minimum size', async () => {
    const doc = await createPdf();
    const fonts = await embedBrandFonts(doc, loadBrandFontFiles());
    expect(fitFontSize(fonts.roboto, 'x'.repeat(500), 50, 20, 8)).toBe(8);
  });

  it('wraps words to a width', async () => {
    const doc = await createPdf();
    const fonts = await embedBrandFonts(doc, loadBrandFontFiles());
    const lines = wrapText(fonts.roboto, 'one two three four five six seven', 12, 80);
    expect(lines.length).toBeGreaterThan(1);
    for (const l of lines) expect(fonts.roboto.widthOfTextAtSize(l, 12)).toBeLessThanOrEqual(80);
    expect(lines.join(' ')).toBe('one two three four five six seven');
  });
});

describe('tables', () => {
  it('draws rows, reports where it stopped, and continues on a new page', async () => {
    const doc = await createPdf();
    const fonts = await embedBrandFonts(doc, loadBrandFontFiles());
    const columns = [
      { header: 'Name', width: 200 },
      { header: 'Part', width: 100 },
    ];
    const rows = Array.from({ length: 100 }, (_, i) => [`Player ${i}`, `Horn ${i % 4}`]);
    let start = 0;
    let pages = 0;
    while (start < rows.length) {
      const page = doc.addPage(PAGE_SIZES.letter);
      pages++;
      const res = drawTable(page, fonts, {
        x: 36,
        top: 756,
        bottom: 36,
        columns,
        rows,
        startRow: start,
      });
      expect(res.nextRow).toBeGreaterThan(start);
      start = res.nextRow;
    }
    expect(pages).toBeGreaterThan(1);
    const text = await extractPdfText(await savePdf(doc));
    expect(text).toContain('Player 0');
    expect(text).toContain('Player 99');
  });
});

describe('logo', () => {
  it('reads the supplied SVG paths and fills without changing them', () => {
    const logo = parseSvgLogo(loadLogoSvg());
    expect(logo.paths.length).toBe(43);
    expect(logo.width).toBeCloseTo(150.984, 3);
    expect(logo.height).toBeCloseTo(78.957, 3);
    expect(new Set(logo.paths.map((p) => p.fill))).toEqual(
      new Set(['#0A2240', '#DCAB27', '#FFFFFF']),
    );
  });
  it('rejects an SVG with no paths', () => {
    expect(() => parseSvgLogo('<svg viewBox="0 0 1 1"></svg>')).toThrow();
  });
});

describe('golden harness', () => {
  it('matches the committed sample text and byte hash', async () => {
    const bytes = await renderSamplePdf(loadBrandFontFiles(), loadLogoSvg());
    await expectGolden('sample', bytes);
  });

  it('fails when one word changes', async () => {
    const bytes = await renderSamplePdf(loadBrandFontFiles(), loadLogoSvg(), { title: 'Changed' });
    await expect(expectGolden('sample', bytes, false)).rejects.toThrow(/golden/i);
  });

  it('extracts the sample text', async () => {
    const text = await extractPdfText(await renderSamplePdf(loadBrandFontFiles(), loadLogoSvg()));
    expect(text).toContain('TMU Orchestra');
  });
});

describe('raster images', () => {
  it('embeds a PNG file unchanged', async () => {
    const png = Uint8Array.from(
      atob(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      ),
      (c) => c.charCodeAt(0),
    );
    const doc = await createPdf();
    const img = await embedRasterImage(doc, png);
    expect([img.width, img.height]).toEqual([1, 1]);
  });
});
