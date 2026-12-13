import type { PDFFont, PDFPage, Color } from 'pdf-lib';

/** The largest size up to `maxSize` at which `text` fits `maxWidth`, never below `minSize`. */
export function fitFontSize(
  font: PDFFont,
  text: string,
  maxWidth: number,
  maxSize: number,
  minSize = 6,
): number {
  const width = font.widthOfTextAtSize(text, maxSize);
  if (width <= maxWidth) return maxSize;
  // Width is linear in size; round down to a tenth so the result always fits.
  const size = Math.floor(((maxSize * maxWidth) / width) * 10) / 10;
  return Math.max(minSize, size);
}

export interface FitTextOptions {
  x: number;
  y: number;
  maxWidth: number;
  maxSize: number;
  minSize?: number;
  color: Color;
  align?: 'left' | 'center' | 'right';
}

/** Draws one line, shrinking it to fit `maxWidth`. Returns the size used. */
export function drawFitText(page: PDFPage, font: PDFFont, text: string, o: FitTextOptions): number {
  const size = fitFontSize(font, text, o.maxWidth, o.maxSize, o.minSize);
  const width = font.widthOfTextAtSize(text, size);
  const offset =
    o.align === 'center' ? (o.maxWidth - width) / 2 : o.align === 'right' ? o.maxWidth - width : 0;
  page.drawText(text, { x: o.x + Math.max(0, offset), y: o.y, size, font, color: o.color });
  return size;
}

/** Splits text into lines no wider than `maxWidth` (a single long word keeps its own line). */
export function wrapText(font: PDFFont, text: string, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
