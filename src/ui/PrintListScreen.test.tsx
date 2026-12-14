import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PrintListScreen } from './PrintListScreen';

const data = vi.hoisted(() => ({
  listConcerts: vi.fn(),
  listPieces: vi.fn(),
  listParts: vi.fn(),
  listChairs: vi.fn(),
  listAssignments: vi.fn(),
  listPeople: vi.fn(),
}));
vi.mock('../data', () => data);
const pdf = vi.hoisted(() => ({ renderFolderPrintListPdf: vi.fn() }));
vi.mock('../pdf', () => pdf);
const download = vi.hoisted(() => ({ downloadPdf: vi.fn() }));
vi.mock('./download', () => download);
vi.mock('./pdfAssets', () => ({ loadPdfAssets: async () => ({ files: {}, logoSvg: '' }) }));

const HORN1 = 'https://onedrive.example/horn1';

beforeEach(() => {
  Object.values(data).forEach((m) => m.mockReset());
  pdf.renderFolderPrintListPdf.mockReset().mockResolvedValue(new Uint8Array([1, 2, 3]));
  download.downloadPdf.mockReset();
  data.listConcerts.mockResolvedValue([
    {
      id: 'c1',
      title: 'Fall',
      startsAt: new Date('2026-12-06T03:30:00Z'),
      programOrder: ['pa'],
    },
  ]);
  data.listPieces.mockResolvedValue([{ id: 'pa', title: 'Alpha' }]);
  data.listParts.mockResolvedValue([
    { id: 'h1', name: 'Horn 1', oneDriveLink: HORN1, pageCount: 4 },
    { id: 'h2', name: 'Horn 2', pageCount: 4 },
  ]);
  data.listChairs.mockResolvedValue([
    { id: 'k1', label: 'Horn 1', section: 'Horn', personId: 'ann' },
    { id: 'k2', label: 'Horn 2', section: 'Horn', personId: 'bob' },
    { id: 'k3', label: 'Horn 3', section: 'Horn' },
  ]);
  data.listAssignments.mockResolvedValue([
    { id: 'k1-pa', concertId: 'c1', chairId: 'k1', pieceId: 'pa', partId: 'h1', copies: 2 },
    { id: 'k2-pa', concertId: 'c1', chairId: 'k2', pieceId: 'pa', partId: 'h2', copies: 1 },
  ]);
  data.listPeople.mockResolvedValue([
    { id: 'ann', status: 'student' },
    { id: 'bob', status: 'professional' },
  ]);
});

async function open() {
  render(<PrintListScreen />);
  await screen.findByRole('option', { name: 'Fall' });
  await userEvent.selectOptions(screen.getByLabelText('Concert'), 'Fall');
  await screen.findByRole('table');
}

describe('PrintListScreen', () => {
  it('lists each folder with its parts and copies', async () => {
    await open();
    const row = screen.getByRole('row', { name: /Horn 1 \(Student\) Alpha Horn 1/ });
    expect(within(row).getByText('Alpha')).toBeVisible();
    expect(screen.getByText('No parts assigned')).toBeVisible();
    expect(screen.getByText('Horn 3 has no person assigned.')).toBeVisible();
  });

  it('opens a part’s OneDrive link in a new tab, and marks a part with no link', async () => {
    await open();
    const link = screen.getByRole('link', { name: /Horn 1/ });
    expect(link).toHaveAttribute('href', HORN1);
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(screen.getByText('(no link)')).toBeVisible();
    expect(screen.getByText('Alpha: Horn 2 has no OneDrive link.')).toBeVisible();
  });

  it('shows the list by part with student and professional batches', async () => {
    await open();
    await userEvent.selectOptions(screen.getByLabelText('Show'), 'By part');
    const row = screen.getAllByRole('row')[1] as HTMLElement;
    expect(
      within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['Alpha', '2', '0', '0', '2', 'Horn 1']);
  });

  it('downloads the checklist PDF for the concert', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Download checklist PDF' }));
    await vi.waitFor(() => expect(download.downloadPdf).toHaveBeenCalled());
    const [name] = download.downloadPdf.mock.calls[0] as [string];
    expect(name).toBe('folder-print-list-Fall.pdf');
    const opts = pdf.renderFolderPrintListPdf.mock.calls[0]?.[1];
    expect(opts.dateText).toBe('Sat, Dec 5, 2026, 7:30 PM PST');
  });

  it('still lists the folders when the program has no pieces', async () => {
    data.listConcerts.mockResolvedValue([
      { id: 'c1', title: 'Fall', startsAt: new Date(), programOrder: [] },
    ]);
    render(<PrintListScreen />);
    await screen.findByRole('option', { name: 'Fall' });
    await userEvent.selectOptions(screen.getByLabelText('Concert'), 'Fall');
    expect(await screen.findByText('Horn 3 has no person assigned.')).toBeVisible();
  });
});
