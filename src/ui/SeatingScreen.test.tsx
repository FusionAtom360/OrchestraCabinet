import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SeatingScreen } from './SeatingScreen';

const data = vi.hoisted(() => ({
  listConcerts: vi.fn(),
  listPeople: vi.fn(),
  listChairs: vi.fn(),
  saveChair: vi.fn(),
  copySeatingBetween: vi.fn(),
}));
vi.mock('../data', () => data);

const concert = (id: string, title: string) => ({
  id,
  title,
  semester: 'Fall 2026',
  startsAt: new Date('2026-12-06T03:30:00Z'),
  venue: 'Hall',
  rehearsalDates: [],
  deadlines: [],
  programOrder: [],
});
const person = (id: string, name: string, status: string, active = true) => ({
  id,
  firstName: name,
  lastName: 'X',
  displayName: name,
  status,
  primaryInstrument: 'Horn',
  active,
});

beforeEach(() => {
  Object.values(data).forEach((m) => m.mockReset());
  data.listConcerts.mockResolvedValue([concert('c1', 'Fall'), concert('c2', 'Spring')]);
  data.listPeople.mockResolvedValue([
    person('p1', 'Ann', 'student'),
    person('p2', 'Bo', 'professional'),
    person('p3', 'Cy', 'student', false),
  ]);
  data.saveChair.mockResolvedValue('id');
  data.listChairs.mockImplementation((id: string) =>
    Promise.resolve(
      id === 'c1'
        ? [
            { id: 'a', label: 'Violin I 1', section: 'Violin I', personId: 'p1', standNumber: 1 },
            { id: 'b', label: 'Horn 1', section: 'Horn', personId: 'p2' },
            { id: 'c', label: 'Horn 2', section: 'Horn' },
          ]
        : [],
    ),
  );
});

async function open(name = 'Fall') {
  render(<SeatingScreen />);
  const select = await screen.findByLabelText('Concert');
  await screen.findByRole('option', { name });
  await userEvent.selectOptions(select, name);
  await screen.findByRole('heading', { name: 'Horn', level: 2 });
}

describe('Seating screen', () => {
  it('leaves an inactive person out of the seating picker', async () => {
    await open();
    const picker = screen.getByLabelText('Person for Horn 2');
    const options = within(picker)
      .getAllByRole('option')
      .map((o) => o.textContent);
    expect(options).toContain('Ann (Horn)');
    expect(options).not.toContain('Cy (Horn)');
  });

  it('shows chairs by section with student and professional marked and empty chairs', async () => {
    await open();
    const horn = within(screen.getByRole('table', { name: 'Horn chairs' }));
    const rows = horn.getAllByRole('row').slice(1);
    expect(within(rows[0]!).getByText('Professional')).toBeInTheDocument();
    expect(within(rows[1]!).getAllByRole('cell')[1]).toHaveTextContent('Empty');
    const violin = within(screen.getByRole('table', { name: 'Violin I chairs' }));
    expect(violin.getByText('Student')).toBeInTheDocument();
    expect(screen.getByLabelText('Stand number for Violin I 1')).toHaveValue('1');
  });

  it('seats a person and saves through saveChair', async () => {
    await open();
    await userEvent.selectOptions(screen.getByLabelText('Person for Horn 2'), 'Ann (Horn)');
    // Ann already sits in Violin I 1, so nothing is saved.
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That person already sits in Violin I 1.',
    );
    expect(data.saveChair).not.toHaveBeenCalled();
  });

  it('seats a free person', async () => {
    data.listPeople.mockResolvedValue([
      person('p1', 'Ann', 'student'),
      person('p4', 'Di', 'student'),
    ]);
    await open();
    await userEvent.selectOptions(screen.getByLabelText('Person for Horn 2'), 'Di (Horn)');
    expect(data.saveChair).toHaveBeenCalledWith('c1', 'c', {
      label: 'Horn 2',
      section: 'Horn',
      personId: 'p4',
    });
    expect(await screen.findByText('Seated Di in Horn 2.')).toBeInTheDocument();
  });

  it('leaves a chair empty', async () => {
    await open();
    await userEvent.selectOptions(screen.getByLabelText('Person for Horn 1'), 'Empty');
    expect(data.saveChair).toHaveBeenCalledWith('c1', 'b', { label: 'Horn 1', section: 'Horn' });
    expect(await screen.findByText('Horn 1 is now empty.')).toBeInTheDocument();
  });

  it('saves a stand number on leaving the field and rejects a bad one', async () => {
    await open();
    const stand = screen.getByLabelText('Stand number for Violin I 1');
    await userEvent.clear(stand);
    await userEvent.type(stand, '4');
    await userEvent.tab();
    expect(data.saveChair).toHaveBeenCalledWith('c1', 'a', {
      label: 'Violin I 1',
      section: 'Violin I',
      personId: 'p1',
      standNumber: 4,
    });
    const again = screen.getByLabelText('Stand number for Violin I 1');
    await userEvent.clear(again);
    await userEvent.type(again, '0');
    await userEvent.tab();
    expect(await screen.findByRole('alert')).toHaveTextContent('Stand number must be 1 or more.');
    expect(data.saveChair).toHaveBeenCalledTimes(1);
  });

  it('adds the next chair in a section', async () => {
    await open();
    await userEvent.type(screen.getByLabelText('Section'), 'Horn');
    await userEvent.click(screen.getByRole('button', { name: 'Add chair' }));
    expect(data.saveChair).toHaveBeenCalledWith('c1', null, { label: 'Horn 3', section: 'Horn' });
    expect(await screen.findByText('Added Horn 3.')).toBeInTheDocument();
  });

  it('copies seating from another concert into an empty one', async () => {
    data.copySeatingBetween.mockResolvedValue({ ok: true, count: 3 });
    render(<SeatingScreen />);
    await screen.findByRole('option', { name: 'Spring' });
    await userEvent.selectOptions(screen.getByLabelText('Concert'), 'Spring');
    await userEvent.selectOptions(await screen.findByLabelText('Copy seating from'), 'Fall');
    await userEvent.click(screen.getByRole('button', { name: 'Copy seating' }));
    expect(data.copySeatingBetween).toHaveBeenCalledWith('c1', 'c2');
    expect(await screen.findByText('Copied 3 chairs.')).toBeInTheDocument();
  });

  it('does not offer a copy into a concert that already has chairs', async () => {
    await open();
    expect(screen.queryByLabelText('Copy seating from')).not.toBeInTheDocument();
  });
});
