import type { PDFFont, PDFPage } from 'pdf-lib';
import type { PrintList } from '../core/folderPrintList';
import { GOLD, LIGHT_GREY, NAVY, PAGE_SIZES } from './brand';
import { createPdf, savePdf } from './document';
import { embedBrandFonts, type BrandFontFiles, type BrandFonts } from './fonts';
import { drawLogo, parseSvgLogo, type SvgLogo } from './logo';
import { drawTable } from './table';
import { drawFitText, wrapText } from './text';

export interface PrintListPdfOptions {
  /** Concert title shown under the heading. */
  concertTitle: string;
  /** Pre-formatted date line (Pacific time), shown beside the title. */
  dateText: string;
}

const [W, H] = PAGE_SIZES.letter;
const M = 40;
const BOTTOM = 54;
const KIND_TEXT = { student: 'Student', professional: 'Professional', empty: 'Nobody seated' };

/**
 * The librarian's checklist: one block per folder (a box to tick for each part), then the
 * total per part for the copier. Same input gives the same bytes.
 */
export async function renderFolderPrintListPdf(
  list: PrintList,
  options: PrintListPdfOptions,
  files: BrandFontFiles,
  logoSvg: string,
): Promise<Uint8Array> {
  const doc = await createPdf(`Folder print list - ${options.concertTitle}`);
  const fonts = await embedBrandFonts(doc, files);
  const logo = parseSvgLogo(logoSvg);
  const pages: PDFPage[] = [];

  const newPage = (first: boolean): { page: PDFPage; y: number } => {
    const page = doc.addPage([W, H]);
    pages.push(page);
    if (first) return { page, y: header(page, fonts, logo, options) };
    drawFitText(page, fonts.robotoLight, `Folder print list - ${options.concertTitle}`, {
      x: M,
      y: H - M,
      maxWidth: W - 2 * M,
      maxSize: 9,
      color: NAVY,
    });
    return { page, y: H - M - 20 };
  };

  let { page, y } = newPage(true);

  const heading = (text: string) => {
    drawFitText(page, fonts.crimsonBold, text, {
      x: M,
      y: y - 16,
      maxWidth: W - 2 * M,
      maxSize: 18,
      color: NAVY,
    });
    page.drawRectangle({ x: M, y: y - 22, width: W - 2 * M, height: 2, color: GOLD });
    y -= 36;
  };

  heading('Folder checklist');
  if (list.folders.length === 0) {
    page.drawText('This concert has no chairs.', {
      x: M,
      y: y - 10,
      size: 11,
      font: fonts.roboto,
      color: NAVY,
    });
    y -= 24;
  }
  const ROW = 16;
  for (const folder of list.folders) {
    const rows = folder.entries.length || 1;
    // Keep a folder's heading with its first two lines.
    if (y - 22 - Math.min(rows, 2) * ROW < BOTTOM) ({ page, y } = newPage(false));
    page.drawRectangle({ x: M, y: y - 18, width: W - 2 * M, height: 18, color: LIGHT_GREY });
    page.drawText(folder.label, {
      x: M + 6,
      y: y - 13,
      size: 11,
      font: fonts.robotoBold,
      color: NAVY,
    });
    drawFitText(page, fonts.roboto, KIND_TEXT[folder.kind], {
      x: M + 6,
      y: y - 13,
      maxWidth: W - 2 * M - 12,
      maxSize: 9,
      color: NAVY,
      align: 'right',
    });
    y -= 22;
    if (folder.entries.length === 0) {
      page.drawText('No parts assigned', {
        x: M + 24,
        y: y - 11,
        size: 10,
        font: fonts.robotoLight,
        color: NAVY,
      });
      y -= ROW;
    }
    for (const e of folder.entries) {
      if (y - ROW < BOTTOM) ({ page, y } = newPage(false));
      page.drawRectangle({
        x: M + 6,
        y: y - 11,
        width: 9,
        height: 9,
        borderColor: NAVY,
        borderWidth: 1,
      });
      const copies = e.copies > 1 ? `  x${e.copies}` : '';
      drawFitText(page, fonts.roboto, `${e.pieceTitle}: ${e.partName}${copies}`, {
        x: M + 24,
        y: y - 10,
        maxWidth: W - 2 * M - 30,
        maxSize: 10,
        color: NAVY,
      });
      y -= ROW;
    }
    y -= 8;
  }

  // Totals for the copier.
  ({ page, y } = newPage(false));
  heading('Total per part');
  if (list.totals.length === 0) {
    page.drawText('No parts are assigned yet.', {
      x: M,
      y: y - 10,
      size: 11,
      font: fonts.roboto,
      color: NAVY,
    });
    y -= 24;
  } else {
    const columns = [
      { header: 'Piece', width: 180 },
      { header: 'Part', width: 120 },
      { header: 'Student', width: 55 },
      { header: 'Professional', width: 70 },
      { header: 'Unassigned', width: 55 },
      { header: 'Total', width: 52 },
    ];
    const rows = list.totals.map((t) => [
      t.pieceTitle,
      t.partName,
      String(t.student),
      String(t.professional),
      String(t.unassigned),
      String(t.total),
    ]);
    let next = 0;
    for (;;) {
      const r = drawTable(page, fonts, {
        x: M,
        top: y,
        bottom: BOTTOM,
        columns,
        rows,
        startRow: next,
      });
      next = r.nextRow;
      y = r.bottom;
      if (next >= rows.length) break;
      ({ page, y } = newPage(false));
    }
  }

  // Warnings for the librarian to resolve before copying.
  if (list.warnings.length > 0) {
    y -= 24;
    if (y - 60 < BOTTOM) ({ page, y } = newPage(false));
    heading('Check before copying');
    for (const w of list.warnings) {
      for (const line of wrapText(fonts.roboto, w.message, 10, W - 2 * M - 14)) {
        if (y - ROW < BOTTOM) ({ page, y } = newPage(false));
        page.drawText(line, { x: M + 14, y: y - 10, size: 10, font: fonts.roboto, color: NAVY });
        y -= 13;
      }
      y -= 3;
    }
  }

  pages.forEach((p, i) => footer(p, fonts.roboto, i + 1, pages.length));
  return savePdf(doc);
}

function header(page: PDFPage, fonts: BrandFonts, logo: SvgLogo, o: PrintListPdfOptions): number {
  drawLogo(page, logo, { x: M, y: H - M - 44, width: 84 });
  drawFitText(page, fonts.crimsonBold, 'Folder print list', {
    x: M + 100,
    y: H - M - 20,
    maxWidth: W - 2 * M - 100,
    maxSize: 28,
    color: NAVY,
  });
  drawFitText(page, fonts.roboto, `${o.concertTitle}  |  ${o.dateText}`, {
    x: M + 100,
    y: H - M - 40,
    maxWidth: W - 2 * M - 100,
    maxSize: 12,
    color: NAVY,
  });
  return H - M - 60;
}

function footer(page: PDFPage, font: PDFFont, n: number, total: number): void {
  drawFitText(page, font, `Page ${n} of ${total}`, {
    x: M,
    y: 28,
    maxWidth: W - 2 * M,
    maxSize: 9,
    color: NAVY,
    align: 'right',
  });
}
