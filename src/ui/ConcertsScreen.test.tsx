import { createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConcertsScreen } from './ConcertsScreen';

const data = vi.hoisted(() => ({
  listConcerts: vi.fn(),
  saveConcert: vi.fn(),
  listPieces: vi.fn(),
}));
vi.mock('../data', () => data);

const piece = (id: string, title: string) => ({
  id,
  title,
  composer: 'C',
  availableParts: [] as string[],
});
const concert = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  title: 'Fall Concert',
  semester: 'Fall 2026',
  startsAt: new Date('2026-03-09T02:30:00Z'), // Sun 8 Mar 2026, 7:30 pm PDT, just after the change
  venue: 'Main Hall',
  rehearsalDates: [],
  deadlines: [],
  programOrder: ['a', 'b', 'c'],
  intermissionAfter: 1,
  ...over,
});

beforeEach(() => {
  Object.values(data).forEach((m) => m.mockReset());
  data.listPieces.mockResolvedValue([piece('a', 'Alpha'), piece('b', 'Beta'), piece('c', 'Gamma')]);
  data.listConcerts.mockResolvedValue([concert()]);
  data.saveConcert.mockResolvedValue('c1');
});

async function open() {
  render(<ConcertsScreen />);
  await userEvent.click(await screen.findByRole('button', { name: 'Fall Concert' }));
  return screen.findByRole('list', { name: 'Program order' });
}
const titles = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map((li) => li.getAttribute('data-title'));

describe('Concerts screen', () => {
  it('shows the concert time in Pacific time with the zone after a daylight saving change', async () => {
    render(<ConcertsScreen />);
    expect(await screen.findByText('Sun, Mar 8, 2026, 7:30 PM PDT')).toBeInTheDocument();
  });

  it('lists the program with the intermission marker in place', async () => {
    const list = await open();
    expect(titles(list)).toEqual(['Alpha', 'Intermission', 'Beta', 'Gamma']);
  });

  it('moves a piece with the keyboard buttons and saves the new order', async () => {
    const list = await open();
    await userEvent.click(within(list).getByRole('button', { name: 'Move Gamma up' }));
    await waitFor(() => expect(data.saveConcert).toHaveBeenCalledTimes(1));
    const [id, saved] = data.saveConcert.mock.calls[0]!;
    expect(id).toBe('c1');
    expect(saved.programOrder).toEqual(['a', 'c', 'b']);
    expect(saved.intermissionAfter).toBe(1);
    expect(titles(screen.getByRole('list', { name: 'Program order' }))).toEqual([
      'Alpha',
      'Intermission',
      'Gamma',
      'Beta',
    ]);
    expect(await screen.findByText('Moved Gamma to position 3 of 4.')).toBeInTheDocument();
  });

  it('cannot move the first item up or the last item down', async () => {
    const list = await open();
    expect(within(list).getByRole('button', { name: 'Move Alpha up' })).toBeDisabled();
    expect(within(list).getByRole('button', { name: 'Move Gamma down' })).toBeDisabled();
  });

  it('reorders by dragging and saves once', async () => {
    const list = await open();
    const items = within(list).getAllByRole('listitem');
    const start = createEvent.dragStart(items[3]!);
    fireEvent(items[3]!, start);
    fireEvent.dragOver(items[0]!);
    fireEvent.drop(items[0]!);
    await waitFor(() => expect(data.saveConcert).toHaveBeenCalledTimes(1));
    expect(data.saveConcert.mock.calls[0]![1].programOrder).toEqual(['c', 'a', 'b']);
    expect(data.saveConcert.mock.calls[0]![1].intermissionAfter).toBe(2);
  });

  it('moves the intermission marker like a piece', async () => {
    const list = await open();
    await userEvent.click(within(list).getByRole('button', { name: 'Move Intermission down' }));
    await waitFor(() => expect(data.saveConcert).toHaveBeenCalledTimes(1));
    expect(data.saveConcert.mock.calls[0]![1].programOrder).toEqual(['a', 'b', 'c']);
    expect(data.saveConcert.mock.calls[0]![1].intermissionAfter).toBe(2);
  });

  it('adds a piece, removes the intermission, and tells the user when a save fails', async () => {
    const list = await open();
    await userEvent.click(within(list).getByRole('button', { name: 'Remove Intermission' }));
    await waitFor(() => expect(data.saveConcert).toHaveBeenCalledTimes(1));
    expect(data.saveConcert.mock.calls[0]![1].intermissionAfter).toBeNull();

    await userEvent.click(
      within(screen.getByRole('list', { name: 'Program order' })).getByRole('button', {
        name: 'Remove Gamma',
      }),
    );
    await waitFor(() => expect(data.saveConcert).toHaveBeenCalledTimes(2));
    data.saveConcert.mockRejectedValueOnce(new Error('offline'));
    await userEvent.selectOptions(screen.getByLabelText('Piece to add'), 'Gamma');
    await userEvent.click(screen.getByRole('button', { name: 'Add to program' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That did not save');
  });

  it('saves the details form with Pacific times and rejects a missing venue', async () => {
    await open();
    await userEvent.click(screen.getByRole('button', { name: 'Edit details' }));
    await userEvent.clear(screen.getByLabelText('Venue'));
    await userEvent.click(screen.getByRole('button', { name: 'Save concert' }));
    expect(await screen.findByText('Venue is required.')).toBeInTheDocument();
    expect(data.saveConcert).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText('Venue'), 'Annex');
    await userEvent.click(screen.getByRole('button', { name: 'Save concert' }));
    await waitFor(() => expect(data.saveConcert).toHaveBeenCalledTimes(1));
    expect(data.saveConcert.mock.calls[0]![1].venue).toBe('Annex');
    expect(data.saveConcert.mock.calls[0]![1].startsAt).toEqual(new Date('2026-03-09T02:30:00Z'));
  });
});
