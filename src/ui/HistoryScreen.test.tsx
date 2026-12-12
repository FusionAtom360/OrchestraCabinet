import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { HistoryCursor, HistoryPage, HistoryRow } from '../data';
import { HistoryScreen } from './HistoryScreen';

const data = vi.hoisted(() => ({
  listHistory: vi.fn(),
  revertEntry: vi.fn(),
}));

vi.mock('../data', () => ({
  listHistory: data.listHistory,
  revertEntry: data.revertEntry,
  HISTORY_PAGE_SIZE: 50,
}));

const row = (id: string, over: Partial<HistoryRow> = {}): HistoryRow => ({
  id,
  collection: 'people',
  recordId: 'p1',
  editorEmail: 'kim@example.com',
  at: new Date('2026-12-11T20:30:00Z'),
  previous: { displayName: 'Ann Lee', primaryInstrument: 'Violin' },
  next: { displayName: 'Anna Lee', primaryInstrument: 'Violin' },
  ...over,
});

const page = (entries: HistoryRow[], next: HistoryCursor | null = null): HistoryPage => ({
  entries,
  next,
});

beforeEach(() => {
  data.listHistory.mockReset();
  data.revertEntry.mockReset();
});

describe('History screen', () => {
  it('lists each change with editor, Pacific time, record and a field-level diff', async () => {
    data.listHistory.mockResolvedValue(page([row('h1')]));
    render(<HistoryScreen />);
    const item = (await screen.findAllByRole('listitem'))[0]!;
    expect(within(item).getByText('kim@example.com')).toBeInTheDocument();
    expect(within(item).getByText('Dec 11, 2026, 12:30 PM')).toBeInTheDocument();
    expect(within(item).getByText(/Anna Lee/, { selector: 'strong' })).toBeInTheDocument();
    expect(within(item).getByText('displayName')).toBeInTheDocument();
    expect(within(item).getByText('Ann Lee')).toBeInTheDocument();
    expect(within(item).getByText('Anna Lee', { selector: 'ins' })).toBeInTheDocument();
    expect(within(item).queryByText('primaryInstrument')).not.toBeInTheDocument();
    expect(data.listHistory).toHaveBeenCalledWith({}, null);
  });

  it('says so when there is nothing yet', async () => {
    data.listHistory.mockResolvedValue(page([]));
    render(<HistoryScreen />);
    expect(await screen.findByText('No changes yet.')).toBeInTheDocument();
  });

  it('shows more only when asked, passing the cursor back', async () => {
    const cursor = { kind: 'HistoryCursor' } as HistoryCursor;
    data.listHistory
      .mockResolvedValueOnce(page([row('h1')], cursor))
      .mockResolvedValueOnce(page([row('h2', { recordId: 'p2' })]));
    render(<HistoryScreen />);
    await screen.findAllByRole('listitem');
    await userEvent.click(screen.getByRole('button', { name: 'Show 50 more' }));
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
    expect(data.listHistory).toHaveBeenLastCalledWith({}, cursor);
    expect(screen.queryByRole('button', { name: 'Show 50 more' })).not.toBeInTheDocument();
  });

  it('filters by collection and editor, starting again from the newest', async () => {
    data.listHistory.mockResolvedValue(page([row('h1')]));
    render(<HistoryScreen />);
    await screen.findAllByRole('listitem');
    await userEvent.selectOptions(screen.getByLabelText('Collection'), 'pieces');
    await userEvent.type(screen.getByLabelText('Editor email'), 'kim@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await waitFor(() =>
      expect(data.listHistory).toHaveBeenLastCalledWith(
        { collection: 'pieces', editorEmail: 'kim@example.com' },
        null,
      ),
    );
  });

  it('reverts one change with a click, then shows the list again', async () => {
    const entry = row('h1');
    data.listHistory
      .mockResolvedValueOnce(page([entry]))
      .mockResolvedValueOnce(
        page([row('h2', { previous: entry.next, next: entry.previous }), entry]),
      );
    data.revertEntry.mockResolvedValue({ historyId: 'h2' });
    render(<HistoryScreen />);
    await userEvent.click(await screen.findByRole('button', { name: /Revert change to Anna Lee/ }));
    expect(data.revertEntry).toHaveBeenCalledWith(entry);
    expect(await screen.findByRole('status')).toHaveTextContent('Reverted');
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
  });

  it('says plainly when a revert fails and when the list cannot load', async () => {
    data.listHistory.mockResolvedValueOnce(page([row('h1')]));
    data.revertEntry.mockRejectedValue(new Error('Nothing to delete'));
    render(<HistoryScreen />);
    await userEvent.click(await screen.findByRole('button', { name: /Revert change/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not revert');

    data.listHistory.mockRejectedValueOnce(new Error('offline'));
    await userEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    expect(await screen.findByText(/Could not load the history/)).toBeInTheDocument();
  });
});
