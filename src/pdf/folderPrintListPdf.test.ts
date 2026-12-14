// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { folderPrintList, type PrintListInput } from '../core/folderPrintList';
import { renderFolderPrintListPdf } from './folderPrintListPdf';
import { expectGolden, extractPdfText, loadBrandFontFiles, loadLogoSvg } from './goldenHarness';

const person = (status: 'student' | 'professional') => ({
  status,
  id: status === 'student' ? 'ann' : 'bob',
});
const link = (id: string) => ({ oneDriveLink: `https://x.example/${id}`, pageCount: 5 });

const input = (): PrintListInput => ({
  concert: { programOrder: ['p1', 'p2'] },
  chairs: [
    { id: 'c1', label: 'Horn 1', section: 'Horn', personId: 'ann' },
    { id: 'c2', label: 'Horn 2', section: 'Horn', personId: 'bob' },
    { id: 'c3', label: 'Violin I 1', section: 'Violin I' },
  ],
  people: [person('student'), person('professional')],
  pieces: [
    {
      id: 'p1',
      title: 'Overture to The Marriage of Figaro',
      parts: [
        { id: 'h1', name: 'Horn 1', ...link('h1') },
        { id: 'h2', name: 'Horn 2', oneDriveLink: 'https://x.example/h2' },
      ],
    },
    { id: 'p2', title: 'Symphony No. 5', parts: [{ id: 'b1', name: 'Horn 1', pageCount: 4 }] },
  ],
  assignments: [
    { id: 'a1', concertId: 'k', pieceId: 'p1', partId: 'h1', chairId: 'c1', copies: 2 },
    { id: 'a2', concertId: 'k', pieceId: 'p1', partId: 'h2', chairId: 'c2', copies: 1 },
    { id: 'a3', concertId: 'k', pieceId: 'p2', partId: 'b1', chairId: 'c1', copies: 1 },
    { id: 'a4', concertId: 'k', pieceId: 'p2', partId: 'b1', chairId: 'c2', copies: 3 },
  ],
});
const options = { concertTitle: 'Fall Concert', dateText: 'Sat, Dec 5, 2026, 7:30 PM PST' };
const render = (i = input()) =>
  renderFolderPrintListPdf(folderPrintList(i), options, loadBrandFontFiles(), loadLogoSvg());

describe('folder print list PDF', () => {
  it('matches the golden text extract and bytes', async () => {
    await expectGolden('folder-print-list', await render());
  });

  it('gives identical bytes for the same data', async () => {
    const [a, b] = [await render(), await render()];
    expect(Buffer.from(a).equals(Buffer.from(b))).toBe(true);
  });

  it('lists each folder with its parts, the totals and the warnings', async () => {
    const text = await extractPdfText(await render());
    expect(text).toContain('Horn 1');
    expect(text).toContain('Overture to The Marriage of Figaro: Horn 1 x2');
    expect(text).toContain('No parts assigned');
    expect(text).toContain('Total per part');
    expect(text).toContain('Check before copying');
    expect(text).toContain('Violin I 1 has no person assigned.');
  });

  it('runs onto more pages for many folders and numbers them', async () => {
    const big = { ...input(), chairs: [...input().chairs] };
    for (let n = 4; n < 80; n++) {
      big.chairs.push({ id: `c${n}`, label: `Horn ${n}`, section: 'Horn' } as never);
    }
    const text = await extractPdfText(await render(big));
    expect(text.split('\f').length).toBeGreaterThan(2);
    expect(text).toContain('Page 2 of');
  });
});
