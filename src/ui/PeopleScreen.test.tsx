import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PeopleScreen } from './PeopleScreen';

const data = vi.hoisted(() => ({
  listPeople: vi.fn(),
  savePerson: vi.fn(),
  deletePerson: vi.fn(),
}));
vi.mock('../data', () => data);

const base = { firstName: 'Ann', lastName: 'Lee', status: 'student', active: true } as const;
const people = [
  { ...base, id: 'p1', displayName: 'Ann Lee', primaryInstrument: 'Violin' },
  {
    ...base,
    id: 'p2',
    displayName: 'Bo Pro',
    lastName: 'Pro',
    status: 'professional',
    primaryInstrument: 'Horn',
  },
  {
    ...base,
    id: 'p3',
    displayName: 'Cy Old',
    lastName: 'Old',
    primaryInstrument: 'Horn',
    active: false,
  },
];

beforeEach(() => {
  Object.values(data).forEach((fn) => fn.mockReset());
  data.listPeople.mockResolvedValue(people);
  data.savePerson.mockResolvedValue('p1');
});

const names = () =>
  screen.getAllByLabelText(/^Display name for /).map((i) => (i as HTMLInputElement).value);

describe('People screen', () => {
  it('blocks deleting a person a concert uses and lists where', async () => {
    data.deletePerson.mockResolvedValue({
      ok: false,
      blocked: {
        title: 'Ann Lee is used by 1 concert, so it cannot be deleted.',
        lines: ['Fall: seated in Horn 3'],
        hint: 'Mark it inactive instead. It drops out of pickers and keeps its history.',
      },
    });
    render(<PeopleScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Ann Lee' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('cannot be deleted');
    expect(alert).toHaveTextContent('Fall: seated in Horn 3');
    expect(screen.getByLabelText('Display name for Ann Lee')).toBeInTheDocument();
  });

  it('removes an unused person from the grid after deleting', async () => {
    data.deletePerson.mockResolvedValue({ ok: true });
    render(<PeopleScreen />);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Ann Lee' }));
    await screen.findByText('Deleted Ann Lee.');
    expect(data.deletePerson).toHaveBeenCalledWith('p1', 'Ann Lee');
    expect(names()).toEqual(['Bo Pro']);
  });

  it('lists active people and hides inactive ones until asked', async () => {
    render(<PeopleScreen />);
    await screen.findByLabelText('Display name for Ann Lee');
    expect(names()).toEqual(['Ann Lee', 'Bo Pro']);
    await userEvent.click(screen.getByLabelText('Show inactive people'));
    expect(names()).toEqual(['Ann Lee', 'Bo Pro', 'Cy Old']);
  });

  it('filtering by professional shows only professionals', async () => {
    render(<PeopleScreen />);
    await screen.findByLabelText('Display name for Ann Lee');
    await userEvent.selectOptions(screen.getByLabelText('Filter by status'), 'professional');
    expect(names()).toEqual(['Bo Pro']);
  });

  it('filters by instrument', async () => {
    render(<PeopleScreen />);
    await screen.findByLabelText('Display name for Ann Lee');
    await userEvent.selectOptions(screen.getByLabelText('Filter by instrument'), 'Horn');
    expect(names()).toEqual(['Bo Pro']);
  });

  it('sorts when a column heading is pressed', async () => {
    render(<PeopleScreen />);
    await screen.findByLabelText('Display name for Ann Lee');
    await userEvent.click(screen.getByRole('button', { name: 'Sort by Display name' }));
    expect(names()).toEqual(['Bo Pro', 'Ann Lee']);
  });

  it('saves an edited cell once, on leaving it', async () => {
    render(<PeopleScreen />);
    const cell = await screen.findByLabelText('Primary instrument for Ann Lee');
    await userEvent.clear(cell);
    await userEvent.type(cell, 'Viola');
    expect(data.savePerson).not.toHaveBeenCalled();
    await userEvent.tab();
    expect(data.savePerson).toHaveBeenCalledTimes(1);
    expect(data.savePerson).toHaveBeenCalledWith(
      'p1',
      expect.objectContaining({ primaryInstrument: 'Viola', displayName: 'Ann Lee' }),
    );
    expect(await screen.findByRole('status')).toHaveTextContent('Saved Ann Lee');
  });

  it('does not save an unchanged cell and explains a refused one', async () => {
    render(<PeopleScreen />);
    const cell = await screen.findByLabelText('Last name for Ann Lee');
    await userEvent.click(cell);
    await userEvent.tab();
    expect(data.savePerson).not.toHaveBeenCalled();
    await userEvent.clear(cell);
    await userEvent.tab();
    expect(await screen.findByRole('alert')).toHaveTextContent('Last name cannot be empty');
    expect(data.savePerson).not.toHaveBeenCalled();
  });

  it('marks someone inactive', async () => {
    render(<PeopleScreen />);
    await userEvent.click(await screen.findByLabelText('Active: Ann Lee'));
    expect(data.savePerson).toHaveBeenCalledWith('p1', expect.objectContaining({ active: false }));
  });

  it('adds a person', async () => {
    render(<PeopleScreen />);
    await screen.findByLabelText('Display name for Ann Lee');
    const form = screen.getByRole('form', { name: 'Add a person' });
    await userEvent.type(within(form).getByLabelText('First name'), 'Di');
    await userEvent.type(within(form).getByLabelText('Last name'), 'Ray');
    await userEvent.type(within(form).getByLabelText('Instrument'), 'Oboe');
    await userEvent.click(within(form).getByRole('button', { name: 'Add person' }));
    expect(data.savePerson).toHaveBeenCalledWith(
      null,
      expect.objectContaining({ displayName: 'Di Ray', primaryInstrument: 'Oboe', active: true }),
    );
  });

  it('shows 200 people at once and records the render time', async () => {
    const many = Array.from({ length: 200 }, (_, i) => ({
      ...base,
      id: `m${i}`,
      displayName: `Person ${String(i).padStart(3, '0')}`,
      primaryInstrument: 'Violin',
    }));
    data.listPeople.mockResolvedValue(many);
    const start = performance.now();
    render(<PeopleScreen />);
    await screen.findByLabelText('Display name for Person 199');
    const ms = performance.now() - start;
    console.info(`PEOPLE_RENDER_200_MS=${Math.round(ms)}`);
    expect(names()).toHaveLength(200);
    expect(ms).toBeLessThan(3000);
  });
});
