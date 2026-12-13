import { rgb } from 'pdf-lib';

/** Brand Navy #0C2340. */
export const NAVY = rgb(12 / 255, 35 / 255, 64 / 255);
/** Brand Gold #DAAA00. Fills and rules only: gold is never used for text on white. */
export const GOLD = rgb(218 / 255, 170 / 255, 0);
export const WHITE = rgb(1, 1, 1);
export const LIGHT_GREY = rgb(0.95, 0.95, 0.93);

/** Page sizes in points (72 per inch), width then height, portrait. */
export type PageSizeName = 'letter' | 'half-letter' | 'tabloid';
export const PAGE_SIZES: Record<PageSizeName, [number, number]> = {
  letter: [612, 792],
  'half-letter': [396, 612],
  tabloid: [792, 1224],
};
