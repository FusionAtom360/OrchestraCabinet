import type { PDFDocument, PDFFont } from 'pdf-lib';

export type BrandFontKey = 'robotoLight' | 'roboto' | 'robotoBold' | 'crimson' | 'crimsonBold';

/** Raw font file bytes (woff or ttf) for each brand font; the caller loads them. */
export type BrandFontFiles = Record<BrandFontKey, Uint8Array>;
export type BrandFonts = Record<BrandFontKey, PDFFont>;

// Fixed names (with a six-letter tag) keep the output identical on every run.
const NAMES: Record<BrandFontKey, string> = {
  robotoLight: 'AAAAAA+Roboto-Light',
  roboto: 'AAAAAB+Roboto-Regular',
  robotoBold: 'AAAAAC+Roboto-Bold',
  crimson: 'AAAAAD+CrimsonText-Regular',
  crimsonBold: 'AAAAAE+CrimsonText-Bold',
};
const KEYS = Object.keys(NAMES) as BrandFontKey[];

/** Embeds Roboto and Crimson Text as subsets, always in the same order. */
export async function embedBrandFonts(
  doc: PDFDocument,
  files: BrandFontFiles,
): Promise<BrandFonts> {
  const out = {} as BrandFonts;
  for (const key of KEYS) {
    out[key] = await doc.embedFont(files[key], { subset: true, customName: NAMES[key] });
  }
  return out;
}
