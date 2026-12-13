import { PDFDocument } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

/** Every PDF carries these dates so the same data always gives the same bytes. */
export const FIXED_DATE = new Date(Date.UTC(2000, 0, 1));

/** A new document with fontkit registered and fixed metadata (deterministic output). */
export async function createPdf(title = 'TMU Orchestra Cabinet'): Promise<PDFDocument> {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.registerFontkit(fontkit);
  doc.setTitle(title);
  doc.setAuthor('TMU Orchestra Cabinet');
  doc.setCreator('TMU Orchestra Cabinet');
  doc.setProducer('TMU Orchestra Cabinet');
  doc.setCreationDate(FIXED_DATE);
  doc.setModificationDate(FIXED_DATE);
  return doc;
}

export async function savePdf(doc: PDFDocument): Promise<Uint8Array> {
  return doc.save({ useObjectStreams: true, addDefaultPage: false, updateFieldAppearances: false });
}
