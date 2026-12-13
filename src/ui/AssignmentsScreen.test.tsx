import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AssignmentsScreen } from './AssignmentsScreen';

const data = vi.hoisted(() => ({
  listConcerts: vi.fn(),
  listPieces: vi.fn(),
  listParts: vi.fn(),
  listChairs: vi.fn(),
  listAssignments: vi.fn(),
  saveAssignment: vi.fn(),
  removeAssignment: vi.fn(),
}));
vi.mock('../data', () => data);

const part = (id: string, name: string) => ({ id, name });
const assignment = (chairId: string, pieceId: string, partId: string, copies = 1) => ({
  id: `${chairId}-${pieceId}`,
  concertId: 'c1',
  chairId,
  pieceId,
  partId,
  copies,
});

beforeEach(() => {
  Object.values(data).forEach((m) => m.mockReset());
  data.listConcerts.mockResolvedValue([
    {
      id: 'c1',
      title: 'Fall',
      semester: 'Fall 2026',
      startsAt: new Date('2026-12-06T03:30:00Z'),
      venue: 'Hall',
      rehearsalDates: [],
      deadlines: [],
      programOrder: ['pa', 'pb'],
    },
    { id: 'c2', title: 'Empty', programOrder: [] },
  ]);
  data.listPieces.mockResolvedValue([
    { id: 'pa', title: 'Alpha', composer: 'X', availableParts: [] },
    { id: 'pb', title: 'Beta', composer: 'Y', availableParts: [] },
  ]);
  data.listParts.mockImplementation((id: string) =>
    Promise.resolve(
      id === 'pa' ? [part('a-h1', 'Horn 1'), part('a-h2', 'Horn 2'), part('a-vn', 'Violin I')] : [],
    ),
  );
  data.listChairs.mockImplementation((id: string) =>
    Promise.resolve(
      id === 'c1'
        ? [
            { id: 'h1', label: 'Horn 1', section: 'Horn' },
            { id: 'h2', label: 'Horn 2', section: 'Horn' },
            { id: 'h3', label: 'Horn 3', section: 'Horn' },
            { id: 'v1', label: 'Violin I 1', section: 'Violin I' },
          ]
        : [],
    ),
  );
  data.listAssignments.mockResolvedValue([assignment('h1', 'pa', 'a-h1', 2)]);
  data.saveAssignment.mockResolvedValue(undefined);
  data.removeAssignment.mockResolvedValue(undefined);
});

async function open(name = 'Fall') {
  render(<AssignmentsScreen />);
  const select = await screen.findByLabelText('Concert');
  await screen.findByRole('option', { name });
  await userEvent.selectOptions(select, name);
  await screen.findByRole('columnheader', { name: /Alpha/ });
}

describe('Part assignments screen', () => {
  it('shows chairs as rows, pieces as columns and the saved part in each cell', async () => {
    await open();
    expect(screen.getByRole('columnheader', { name: /Beta/ })).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: /Horn 3/ })).toBeInTheDocument();
    expect(screen.getByLabelText('Part for Horn 1 in Alpha')).toHaveValue('a-h1');
    expect(screen.getByLabelText('Part for Horn 2 in Alpha')).toHaveValue('');
    expect(screen.getByLabelText('Copies for Horn 1 in Alpha')).toHaveValue('2');
  });

  it('shows a copy count for wind and brass only', async () => {
    data.listAssignments.mockResolvedValue([assignment('v1', 'pa', 'a-vn')]);
    await open();
    expect(screen.queryByLabelText(/Copies for Violin I 1/)).not.toBeInTheDocument();
  });

  it('saves a chosen part through saveAssignment and clears it with removeAssignment', async () => {
    await open();
    await userEvent.selectOptions(screen.getByLabelText('Part for Horn 3 in Alpha'), 'Horn 2');
    expect(data.saveAssignment).toHaveBeenCalledWith('c1', 'h3-pa', {
      concertId: 'c1',
      pieceId: 'pa',
      partId: 'a-h2',
      chairId: 'h3',
      copies: 1,
    });
    expect(await screen.findByText('Saved Horn 3.')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Part for Horn 1 in Alpha'), 'None');
    expect(data.removeAssignment).toHaveBeenCalledWith('c1', 'h1-pa');
    expect(await screen.findByText('Cleared Horn 1.')).toBeInTheDocument();
  });

  it('flags a part already given to another chair', async () => {
    await open();
    expect(screen.queryByText(/Also given to/)).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Part for Horn 2 in Alpha'), 'Horn 1');
    expect(await screen.findAllByText(/Also given to/)).toHaveLength(2);
    expect(screen.getByText('Also given to Horn 1')).toBeInTheDocument();
    expect(screen.getByText('Also given to Horn 2')).toBeInTheDocument();
  });

  it('saves a new copy count on leaving the field and rejects a bad one', async () => {
    await open();
    const copies = screen.getByLabelText('Copies for Horn 1 in Alpha');
    await userEvent.clear(copies);
    await userEvent.type(copies, '3');
    await userEvent.tab();
    expect(data.saveAssignment).toHaveBeenCalledWith(
      'c1',
      'h1-pa',
      expect.objectContaining({ copies: 3, partId: 'a-h1' }),
    );
    const again = screen.getByLabelText('Copies for Horn 1 in Alpha');
    await userEvent.clear(again);
    await userEvent.type(again, '0');
    await userEvent.tab();
    expect(await screen.findByRole('alert')).toHaveTextContent('Copies must be a whole number');
    expect(data.saveAssignment).toHaveBeenCalledTimes(1);
  });

  it('fills down the empty chairs below in the same section', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Fill down Horn 1 in Alpha' }));
    expect(await screen.findByText('Filled 2 chairs below Horn 1.')).toBeInTheDocument();
    expect(data.saveAssignment).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText('Part for Horn 3 in Alpha')).toHaveValue('a-h1');
    expect(screen.getByLabelText('Copies for Horn 3 in Alpha')).toHaveValue('2');
  });

  it('fills a row from the part named like the chair', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Same as chair label for Horn 2' }));
    expect(await screen.findByText('Filled 1 cells for Horn 2.')).toBeInTheDocument();
    expect(screen.getByLabelText('Part for Horn 2 in Alpha')).toHaveValue('a-h2');
  });

  it('links a piece with no parts to the Library and disables its cells', async () => {
    await open();
    const header = screen.getByRole('columnheader', { name: /Beta/ });
    expect(header).toHaveTextContent('No parts yet');
    const link = screen.getByRole('link', { name: 'Add parts in the Library' });
    expect(link).toHaveAttribute('href', '#/library');
    expect(screen.getByLabelText('Part for Horn 1 in Beta')).toBeDisabled();
  });

  it('says so when a concert has no chairs or no pieces', async () => {
    data.listChairs.mockResolvedValue([]);
    render(<AssignmentsScreen />);
    await screen.findByRole('option', { name: 'Fall' });
    await userEvent.selectOptions(screen.getByLabelText('Concert'), 'Fall');
    expect(await screen.findByRole('link', { name: 'Seating' })).toHaveAttribute(
      'href',
      '#/seating',
    );
  });

  it('tells the user when a save fails', async () => {
    data.saveAssignment.mockRejectedValue(new Error('offline'));
    await open();
    await userEvent.selectOptions(screen.getByLabelText('Part for Horn 3 in Alpha'), 'Horn 2');
    expect(await screen.findByRole('alert')).toHaveTextContent('That did not save');
  });
});
