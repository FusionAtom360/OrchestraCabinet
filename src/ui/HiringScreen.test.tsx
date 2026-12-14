import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HiringScreen } from './HiringScreen';

const data = vi.hoisted(() => ({ listConcerts: vi.fn(), listChairs: vi.fn() }));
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

beforeEach(() => {
  Object.values(data).forEach((m) => m.mockReset());
  data.listConcerts.mockResolvedValue([concert('c1', 'Fall'), concert('c2', 'Spring')]);
  data.listChairs.mockImplementation((id: string) =>
    Promise.resolve(
      id === 'c1'
        ? [
            { id: 'a', label: 'Violin I 1', section: 'Violin I', personId: 'p1' },
            { id: 'b', label: 'Horn 1', section: 'Horn', personId: 'p2' },
            { id: 'c', label: 'Horn 2', section: 'Horn' },
            { id: 'd', label: 'Horn 3', section: 'Horn' },
          ]
        : [{ id: 'e', label: 'Tuba 1', section: 'Tuba', personId: 'p3' }],
    ),
  );
});

async function open(name: string) {
  render(<HiringScreen />);
  const select = await screen.findByLabelText('Concert');
  await screen.findByRole('option', { name });
  await userEvent.selectOptions(select, name);
}

describe('Hiring needs screen', () => {
  it('asks for a concert first', async () => {
    render(<HiringScreen />);
    expect(await screen.findByLabelText('Concert')).toBeInTheDocument();
    expect(screen.getByText('Choose a concert to see its open chairs.')).toBeInTheDocument();
  });

  it('lists the empty chairs by section with counts', async () => {
    await open('Fall');
    expect(await screen.findByText('2 chairs need a person.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Horn', level: 2 })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Violin I', level: 2 })).toBeNull();
    const list = within(screen.getByRole('list', { name: 'Horn open chairs' }));
    expect(list.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Horn 2', 'Horn 3']);
    expect(screen.getByText('2 of 3 open')).toBeInTheDocument();
  });

  it('says so when every chair is filled', async () => {
    await open('Spring');
    expect(await screen.findByText('Every chair has a person.')).toBeInTheDocument();
  });

  it('says so when the concert has no chairs', async () => {
    data.listChairs.mockResolvedValue([]);
    await open('Fall');
    expect(
      await screen.findByText('This concert has no chairs yet. Add them on Seating.'),
    ).toBeInTheDocument();
  });
});
