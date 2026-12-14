import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LibraryScreen } from './LibraryScreen';

const data = vi.hoisted(() => ({
  listPieces: vi.fn(),
  listParts: vi.fn(),
  savePiece: vi.fn(),
  savePart: vi.fn(),
  deletePiece: vi.fn(),
  deletePart: vi.fn(),
}));
vi.mock('../data', () => data);

const piece = (id: string, title: string, composer: string) => ({
  id,
  title,
  composer,
  availableParts: [] as string[],
});

beforeEach(() => {
  Object.values(data).forEach((m) => m.mockReset());
  data.listPieces.mockResolvedValue([
    piece('a', 'New World', 'Antonín Dvořák'),
    piece('b', 'Capriccio Italien', 'Pyotr Ilyich Tchaikovsky'),
  ]);
  data.listParts.mockResolvedValue([]);
  data.savePart.mockResolvedValue('p');
  data.savePiece.mockResolvedValue('a');
});

describe('Library screen', () => {
  it('blocks deleting a used piece and shows where it is used', async () => {
    data.deletePiece.mockResolvedValue({
      ok: false,
      blocked: {
        title: 'New World is used by 1 concert, so it cannot be deleted.',
        lines: ['Fall: in the program'],
        hint: 'Mark it inactive instead. It drops out of pickers and keeps its history.',
      },
    });
    render(<LibraryScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'New World' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete piece' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Fall: in the program');
    expect(screen.getByRole('button', { name: 'New World' })).toBeInTheDocument();
  });

  it('deletes an unused piece and drops it from the list', async () => {
    data.deletePiece.mockResolvedValue({ ok: true });
    render(<LibraryScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Capriccio Italien' }));
    data.listPieces.mockResolvedValue([piece('a', 'New World', 'Dvorak')]);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete piece' }));
    await screen.findByText('Deleted Capriccio Italien.');
    expect(data.deletePiece).toHaveBeenCalledWith('b', 'Capriccio Italien');
    expect(screen.queryByRole('button', { name: 'Capriccio Italien' })).not.toBeInTheDocument();
  });

  it('marks a piece inactive by saving active: false', async () => {
    render(<LibraryScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'New World' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Mark piece inactive' }));
    await waitFor(() => expect(data.savePiece).toHaveBeenCalled());
    expect(data.savePiece.mock.calls[0]?.[1]).toMatchObject({ active: false });
  });

  it('filters the piece list by composer', async () => {
    render(<LibraryScreen />);
    expect(await screen.findByRole('button', { name: 'New World' })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Filter by composer'), 'tchaik');
    expect(screen.queryByRole('button', { name: 'New World' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Capriccio Italien' })).toBeInTheDocument();
  });

  it('creates 20 parts from 20 pasted rows', async () => {
    render(<LibraryScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'New World' }));
    await screen.findByRole('heading', { name: 'Parts' });
    const rows = Array.from({ length: 20 }, (_, i) => `Violin ${i + 1}\thttps://x.org/${i}\t3`);
    fireEvent.change(screen.getByLabelText(/Paste parts/), { target: { value: rows.join('\n') } });
    await userEvent.click(screen.getByRole('button', { name: 'Add pasted parts' }));
    await waitFor(() => expect(data.savePart).toHaveBeenCalledTimes(20));
    expect(data.savePart.mock.calls[0]).toEqual([
      'a',
      null,
      { name: 'Violin 1', number: 1, oneDriveLink: 'https://x.org/0', pageCount: 3 },
    ]);
    expect(await screen.findByText('Added 20 parts.')).toBeInTheDocument();
  });

  it('rejects a link that is not https and saves nothing', async () => {
    render(<LibraryScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'New World' }));
    await screen.findByRole('heading', { name: 'Parts' });
    fireEvent.change(screen.getByLabelText(/Paste parts/), {
      target: { value: 'Horn 1\thttps://x.org/1\nHorn 2\thttp://x.org/2' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Add pasted parts' }));
    expect(
      await screen.findByText('Row 2: The link must start with https://.'),
    ).toBeInTheDocument();
    expect(data.savePart).not.toHaveBeenCalled();
  });

  it('rejects a single part link that is not https', async () => {
    data.listParts.mockResolvedValue([{ id: 'p1', name: 'Horn 1' }]);
    render(<LibraryScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'New World' }));
    const input = await screen.findByLabelText('OneDrive link for Horn 1');
    await userEvent.type(input, 'http://x.org/1');
    await userEvent.click(screen.getByRole('button', { name: 'Save link for Horn 1' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('must start with https://');
    expect(data.savePart).not.toHaveBeenCalled();
  });

  it('marks parts with no link and counts them', async () => {
    data.listParts.mockResolvedValue([
      { id: 'p1', name: 'Horn 1', oneDriveLink: 'https://x.org/1' },
      { id: 'p2', name: 'Tuba' },
    ]);
    render(<LibraryScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'New World' }));
    expect(await screen.findByText('1 part has no link yet.')).toBeInTheDocument();
    const tuba = screen.getByRole('row', { name: /Tuba/ });
    expect(within(tuba).getByText('No link')).toBeInTheDocument();
    expect(
      within(screen.getByRole('row', { name: /Horn 1/ })).getByText('Has link'),
    ).toBeInTheDocument();
  });

  it('adds a piece and asks for a title and composer when missing', async () => {
    render(<LibraryScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Add piece' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save piece' }));
    expect(await screen.findByText('Enter a title.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Title'), 'Finlandia');
    await userEvent.type(screen.getByLabelText('Composer'), 'Sibelius');
    await userEvent.type(screen.getByLabelText(/Duration/), '8:30');
    await userEvent.click(screen.getByRole('button', { name: 'Save piece' }));
    await waitFor(() =>
      expect(data.savePiece).toHaveBeenCalledWith(null, {
        title: 'Finlandia',
        composer: 'Sibelius',
        durationSeconds: 510,
        availableParts: [],
      }),
    );
  });
});
