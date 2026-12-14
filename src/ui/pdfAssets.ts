import type { BrandFontFiles } from '../pdf';
import logoUrl from '../assets/tmu-logo-full-color.svg?url';
import robotoLight from '@fontsource/roboto/files/roboto-latin-300-normal.woff?url';
import roboto from '@fontsource/roboto/files/roboto-latin-400-normal.woff?url';
import robotoBold from '@fontsource/roboto/files/roboto-latin-700-normal.woff?url';
import crimson from '@fontsource/crimson-text/files/crimson-text-latin-400-normal.woff?url';
import crimsonBold from '@fontsource/crimson-text/files/crimson-text-latin-700-normal.woff?url';

const bytes = async (url: string) => new Uint8Array(await (await fetch(url)).arrayBuffer());

/** The brand font files and the supplied logo, fetched from the app's own hosting. */
export async function loadPdfAssets(): Promise<{ files: BrandFontFiles; logoSvg: string }> {
  const [light, regular, bold, serif, serifBold, logoSvg] = await Promise.all([
    bytes(robotoLight),
    bytes(roboto),
    bytes(robotoBold),
    bytes(crimson),
    bytes(crimsonBold),
    fetch(logoUrl).then((r) => r.text()),
  ]);
  return {
    files: {
      robotoLight: light,
      roboto: regular,
      robotoBold: bold,
      crimson: serif,
      crimsonBold: serifBold,
    },
    logoSvg,
  };
}
