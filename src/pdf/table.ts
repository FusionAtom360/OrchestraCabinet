import type { PDFPage } from 'pdf-lib';
import { LIGHT_GREY, NAVY, WHITE } from './brand';
import type { BrandFonts } from './fonts';
import { drawFitText } from './text';

export interface TableColumn {
  header: string;
  width: number;
}

export interface TableOptions {
  x: number;
  /** Top edge of the table in page coordinates. */
  top: number;
  /** Lowest y the table may reach. */
  bottom: number;
  columns: TableColumn[];
  rows: string[][];
  startRow?: number;
  fontSize?: number;
  rowHeight?: number;
}

export interface TableResult {
  /** Index of the first row not drawn; equals rows.length when all fit. */
  nextRow: number;
  /** Bottom edge of what was drawn. */
  bottom: number;
}

/** Draws a header row and as many rows as fit; call again on a new page from `nextRow`. */
export function drawTable(page: PDFPage, fonts: BrandFonts, o: TableOptions): TableResult {
  const size = o.fontSize ?? 10;
  const rowHeight = o.rowHeight ?? size + 10;
  const totalWidth = o.columns.reduce((sum, c) => sum + c.width, 0);
  const pad = 4;

  const drawRow = (cells: string[], top: number, header: boolean, shade: boolean) => {
    const bottom = top - rowHeight;
    if (header)
      page.drawRectangle({ x: o.x, y: bottom, width: totalWidth, height: rowHeight, color: NAVY });
    else if (shade)
      page.drawRectangle({
        x: o.x,
        y: bottom,
        width: totalWidth,
        height: rowHeight,
        color: LIGHT_GREY,
      });
    let x = o.x;
    o.columns.forEach((col, i) => {
      drawFitText(page, header ? fonts.robotoBold : fonts.roboto, cells[i] ?? '', {
        x: x + pad,
        y: bottom + (rowHeight - size) / 2 + 1,
        maxWidth: col.width - 2 * pad,
        maxSize: size,
        minSize: 6,
        color: header ? WHITE : NAVY,
      });
      x += col.width;
    });
    page.drawLine({
      start: { x: o.x, y: bottom },
      end: { x: o.x + totalWidth, y: bottom },
      thickness: 0.5,
      color: NAVY,
    });
    return bottom;
  };

  let top = drawRow(
    o.columns.map((c) => c.header),
    o.top,
    true,
    false,
  );
  let row = o.startRow ?? 0;
  while (row < o.rows.length && (top - rowHeight >= o.bottom || row === (o.startRow ?? 0))) {
    top = drawRow(o.rows[row] ?? [], top, false, row % 2 === 1);
    row++;
  }
  return { nextRow: row, bottom: top };
}
