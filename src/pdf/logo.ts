import { PDFDocument, PDFImage, PDFPage, rgb } from 'pdf-lib';

export interface LogoPath {
  d: string;
  fill: string;
}
export interface SvgLogo {
  minX: number;
  minY: number;
  width: number;
  height: number;
  paths: LogoPath[];
}

const attr = (tag: string, name: string) =>
  new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? null;

/** Reads the supplied logo SVG (src/assets) as is: its viewBox and each path with its fill. */
export function parseSvgLogo(svg: string): SvgLogo {
  const vb = attr(/<svg[^>]*>/.exec(svg)?.[0] ?? '', 'viewBox')
    ?.trim()
    .split(/\s+/)
    .map(Number);
  if (!vb || vb.length !== 4 || vb.some((n) => !Number.isFinite(n))) {
    throw new Error('Logo SVG has no usable viewBox.');
  }
  const paths: LogoPath[] = [];
  for (const tag of svg.match(/<path\b[^>]*>/g) ?? []) {
    const d = attr(tag, 'd');
    if (d) paths.push({ d, fill: attr(tag, 'fill') ?? '#000000' });
  }
  if (paths.length === 0) throw new Error('Logo SVG has no paths.');
  return { minX: vb[0]!, minY: vb[1]!, width: vb[2]!, height: vb[3]!, paths };
}

function hexColor(hex: string) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Unsupported logo fill ${hex}.`);
  const n = parseInt(m[1]!, 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

/** Draws the logo with its bottom-left corner at (x, y), scaled evenly to `width` points. */
export function drawLogo(
  page: PDFPage,
  logo: SvgLogo,
  o: { x: number; y: number; width: number },
): { width: number; height: number } {
  const scale = o.width / logo.width;
  const originX = o.x - logo.minX * scale;
  const originY = o.y + (logo.minY + logo.height) * scale;
  for (const p of logo.paths) {
    page.drawSvgPath(p.d, { x: originX, y: originY, scale, color: hexColor(p.fill) });
  }
  return { width: o.width, height: logo.height * scale };
}

/** Embeds a supplied PNG or JPEG image file unchanged. */
export async function embedRasterImage(doc: PDFDocument, bytes: Uint8Array): Promise<PDFImage> {
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  return isPng ? doc.embedPng(bytes) : doc.embedJpg(bytes);
}
