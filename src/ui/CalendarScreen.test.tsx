import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { CalendarItem } from '../core';
import { CalendarScreen } from './CalendarScreen';

const data = vi.hoisted(() => ({
  listEventsInRange: vi.fn(),
  listConcertEvents: vi.fn(),
  listConcertOptions: vi.fn(),
  saveEvent: vi.fn(),
  deleteEvent: vi.fn(),
}));
const download = vi.hoisted(() => ({ downloadTextFile: vi.fn() }));

vi.mock('../data', () => data);
vi.mock('./download', () => download);

const rehearsal: CalendarItem = {
  id: 'e1',
  type: 'rehearsal',
  date: new Date('2026-12-02T01:00:00Z'), // Dec 1, 5:00 PM Pacific
  description: 'Full orchestra rehearsal',
  concertId: 'c1',
};
const concert: CalendarItem = {
  id: 'e2',
  type: 'concert',
  date: new Date('2026-12-06T03:30:00Z'), // Dec 5, 7:30 PM Pacific
  description: 'Fall Concert',
  concertId: 'c1',
};
const TODAY = new Date('2026-12-13T20:00:00Z');

beforeEach(() => {
  Object.values(data).forEach((m) => m.mockReset());
  download.downloadTextFile.mockReset();
  data.listEventsInRange.mockResolvedValue([rehearsal, concert]);
  data.listConcertOptions.mockResolvedValue([{ id: 'c1', title: 'Fall Concert' }]);
  data.listConcertEvents.mockResolvedValue([rehearsal, concert]);
  data.saveEvent.mockResolvedValue('new1');
  data.deleteEvent.mockResolvedValue(undefined);
});

const open = async () => {
  const user = userEvent.setup();
  render(<CalendarScreen today={TODAY} />);
  await screen.findByRole('button', { name: /Rehearsal: Full orchestra rehearsal/ });
  return user;
};

describe('Calendar screen', () => {
  it('reads only the visible month, and again only when the month changes', async () => {
    const user = await open();
    expect(screen.getByRole('heading', { name: 'December 2026' })).toBeInTheDocument();
    expect(data.listEventsInRange).toHaveBeenCalledTimes(1);
    expect(data.listEventsInRange).toHaveBeenLastCalledWith(
      new Date('2026-12-01T08:00:00Z'),
      new Date('2027-01-01T08:00:00Z'),
    );
    await user.click(screen.getByRole('button', { name: 'Next month' }));
    expect(await screen.findByRole('heading', { name: 'January 2027' })).toBeInTheDocument();
    expect(data.listEventsInRange).toHaveBeenCalledTimes(2);
    expect(data.listEventsInRange).toHaveBeenLastCalledWith(
      new Date('2027-01-01T08:00:00Z'),
      new Date('2027-02-01T08:00:00Z'),
    );
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(await screen.findByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
    expect(data.listEventsInRange).toHaveBeenLastCalledWith(
      new Date('2026-11-01T07:00:00Z'),
      new Date('2026-12-01T08:00:00Z'),
    );
  });

  it('puts each event on its Pacific day in the month view', async () => {
    await open();
    const grid = screen.getByRole('table', { name: 'December 2026' });
    const dec5 = within(grid).getByRole('cell', { name: /^5/ });
    expect(within(dec5).getByText(/Concert: Fall Concert/)).toBeInTheDocument();
    expect(within(dec5).getByText('7:30 PM')).toBeInTheDocument();
    const dec1 = within(grid).getByRole('cell', { name: /^1(?!\d)/ });
    expect(within(dec1).getByText(/Rehearsal/)).toBeInTheDocument();
  });

  it('lists the month in date order with Pacific times in the list view', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'List' }));
    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Dec 1');
    expect(items[0]).toHaveTextContent('5:00 PM');
    expect(items[0]).toHaveTextContent('Rehearsal: Full orchestra rehearsal');
    expect(items[1]).toHaveTextContent('Dec 5');
    expect(items[1]).toHaveTextContent('7:30 PM');
  });

  it('says so when the month is empty', async () => {
    data.listEventsInRange.mockResolvedValue([]);
    render(<CalendarScreen today={TODAY} />);
    await userEvent.click(await screen.findByRole('button', { name: 'List' }));
    expect(await screen.findByText('Nothing scheduled this month.')).toBeInTheDocument();
  });

  it('adds an event, typed in Pacific time, and reloads the month', async () => {
    const user = await open();
    await user.selectOptions(screen.getByLabelText('Type'), 'sectional');
    await user.type(screen.getByLabelText('Date'), '2026-12-09');
    await user.type(screen.getByLabelText('Time (Pacific)'), '18:30');
    await user.selectOptions(screen.getByLabelText('Concert'), 'c1');
    await user.type(screen.getByLabelText('Description'), 'Strings');
    await user.click(screen.getByRole('button', { name: 'Add event' }));
    await waitFor(() => expect(data.saveEvent).toHaveBeenCalledTimes(1));
    expect(data.saveEvent).toHaveBeenCalledWith(
      {
        type: 'sectional',
        date: new Date('2026-12-10T02:30:00Z'),
        concertId: 'c1',
        description: 'Strings',
      },
      undefined,
    );
    await waitFor(() => expect(data.listEventsInRange).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole('status')).toHaveTextContent('Saved.');
  });

  it('will not save without a date and time', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: 'Add event' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Enter a date and a time');
    expect(data.saveEvent).not.toHaveBeenCalled();
  });

  it('edits an existing event with its fields filled in', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: /Rehearsal: Full orchestra rehearsal/ }));
    expect(screen.getByLabelText('Date')).toHaveValue('2026-12-01');
    expect(screen.getByLabelText('Time (Pacific)')).toHaveValue('17:00');
    expect(screen.getByLabelText('Type')).toHaveValue('rehearsal');
    expect(screen.getByLabelText('Concert')).toHaveValue('c1');
    const time = screen.getByLabelText('Time (Pacific)');
    await user.clear(time);
    await user.type(time, '18:00');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(data.saveEvent).toHaveBeenCalledTimes(1));
    expect(data.saveEvent).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'rehearsal', date: new Date('2026-12-02T02:00:00Z') }),
      'e1',
    );
  });

  it('deletes only after a second, explicit click', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: /Rehearsal: Full orchestra rehearsal/ }));
    await user.click(screen.getByRole('button', { name: 'Delete event' }));
    expect(data.deleteEvent).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Yes, delete this event' }));
    await waitFor(() => expect(data.deleteEvent).toHaveBeenCalledWith('e1'));
  });

  it('downloads one event as .ics', async () => {
    const user = await open();
    await user.click(screen.getByRole('button', { name: /Concert: Fall Concert/ }));
    await user.click(screen.getByRole('button', { name: 'Add to Outlook' }));
    expect(download.downloadTextFile).toHaveBeenCalledTimes(1);
    const [name, text, mime] = download.downloadTextFile.mock.calls[0]!;
    expect(name).toBe('concert-2026-12-05.ics');
    expect(mime).toBe('text/calendar');
    expect(text).toContain('DTSTART:20261206T033000Z');
    expect(text).toContain('SUMMARY:Concert: Fall Concert');
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  });

  it('downloads a whole concert as .ics', async () => {
    const user = await open();
    await user.selectOptions(screen.getByLabelText('Whole concert'), 'c1');
    await user.click(screen.getByRole('button', { name: 'Add whole concert to Outlook' }));
    await waitFor(() => expect(download.downloadTextFile).toHaveBeenCalledTimes(1));
    expect(data.listConcertEvents).toHaveBeenCalledWith('c1');
    const [name, text] = download.downloadTextFile.mock.calls[0]!;
    expect(name).toBe('fall-concert.ics');
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });

  it('says when a concert has no events to download', async () => {
    data.listConcertEvents.mockResolvedValue([]);
    const user = await open();
    await user.selectOptions(screen.getByLabelText('Whole concert'), 'c1');
    await user.click(screen.getByRole('button', { name: 'Add whole concert to Outlook' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('has no events yet');
    expect(download.downloadTextFile).not.toHaveBeenCalled();
  });

  it('shows a plain message when the month cannot be loaded', async () => {
    data.listEventsInRange.mockRejectedValue(new Error('offline'));
    render(<CalendarScreen today={TODAY} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the calendar');
  });
});
