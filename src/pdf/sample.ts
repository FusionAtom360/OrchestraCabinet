import { GOLD, NAVY, PAGE_SIZES } from './brand';
import { createPdf, savePdf } from './document';
import { embedBrandFonts, type BrandFontFiles } from './fonts';
import { drawLogo, parseSvgLogo } from './logo';
import { drawTable } from './table';
import { drawFitText } from './text';

/** A one-page sample of every helper; the golden harness checks it. */
export async function renderSamplePdf(
  files: BrandFontFiles,
  logoSvg: string,
  options: { title?: string } = {},
): Promise<Uint8Array> {
  const doc = await createPdf('PDF foundation sample');
  const fonts = await embedBrandFonts(doc, files);
  const [w, h] = PAGE_SIZES.letter;
  const page = doc.addPage([w, h]);
  const margin = 36;

  drawLogo(page, parseSvgLogo(logoSvg), { x: margin, y: h - margin - 60, width: 114 });
  drawFitText(page, fonts.crimsonBold, options.title ?? 'TMU Orchestra Cabinet - PDF sample', {
    x: margin,
    y: h - 130,
    maxWidth: w - 2 * margin,
    maxSize: 28,
    color: NAVY,
  });
  page.drawRectangle({ x: margin, y: h - 142, width: w - 2 * margin, height: 3, color: GOLD });
  drawFitText(page, fonts.robotoLight, 'INSTRUMENT | ROLE in Roboto Light', {
    x: margin,
    y: h - 170,
    maxWidth: w - 2 * margin,
    maxSize: 20,
    color: NAVY,
  });
  drawTable(page, fonts, {
    x: margin,
    top: h - 200,
    bottom: margin,
    columns: [
      { header: 'Name', width: 220 },
      { header: 'Instrument', width: 160 },
      { header: 'Role', width: 160 },
    ],
    rows: [
      ['Alexandria Adair', 'Horn', 'Student Musician'],
      ['Sam Rivera', 'Violin I', 'Professional'],
      ['Jo Park', 'Cello', 'Student Musician'],
    ],
  });
  return savePdf(doc);
}
