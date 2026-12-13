import { PDFArray, PDFDict, PDFDocument, PDFName } from 'pdf-lib';

export interface EmbeddedFontInfo {
  name: string;
  embedded: boolean;
}

/** Parses a PDF and lists each font with whether its font file is embedded. */
export async function listEmbeddedFonts(bytes: Uint8Array): Promise<EmbeddedFontInfo[]> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const out: EmbeddedFontInfo[] = [];
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict) || obj instanceof PDFArray) continue;
    const type = obj.get(PDFName.of('Type'));
    if (type === PDFName.of('FontDescriptor')) {
      const name = obj.get(PDFName.of('FontName'));
      const embedded = ['FontFile', 'FontFile2', 'FontFile3'].some((k) => obj.has(PDFName.of(k)));
      out.push({ name: name instanceof PDFName ? name.decodeText() : '', embedded });
    } else if (type === PDFName.of('Font')) {
      const sub = obj.get(PDFName.of('Subtype'));
      const base = obj.get(PDFName.of('BaseFont'));
      if (
        (sub === PDFName.of('Type1') || sub === PDFName.of('TrueType')) &&
        !obj.has(PDFName.of('FontDescriptor'))
      ) {
        out.push({ name: base instanceof PDFName ? base.decodeText() : '', embedded: false });
      }
    }
  }
  return out;
}
