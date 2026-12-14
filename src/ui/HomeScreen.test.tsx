import { render, screen, within } from '@testing-library/react';
import { HomeScreen } from './HomeScreen';

const data = vi.hoisted(() => ({ loadHome: vi.fn() }));
vi.mock('../data', () => data);

const home = (over: Record<string, unknown> = {}) => ({
  events: [
    {
      id: 'e1',
      type: 'rehearsal',
      date: new Date('2026-11-18T01:00:00Z'),
      description: 'Full orchestra rehearsal',
    },
    { id: 'e2', type: 'sectional', date: new Date('2026-11-20T01:00:00Z') },
  ],
  deadlines: [{ label: 'Seating posted', date: new Date('2026-11-13T20:00:00Z') }],
  concert: {
    id: 'c1',
    title: 'Placeholder Fall Concert',
    startsAt: new Date('2026-12-06T03:30:00Z'),
  },
  warnings: [
    { type: 'unassigned-chair', chairId: 'x', message: 'Horn 2 has no person assigned.' },
    {
      type: 'part-without-link',
      pieceId: 'p',
      partId: 'q',
      message: 'Horn 1 has no OneDrive link.',
    },
  ],
  links: [{ label: 'OneDrive Librarian folder', url: 'https://example.org/librarian-folder' }],
  reads: ['events', 'concerts', 'settings', 'chairs', 'assignments', 'people', 'pieces', 'parts'],
  ...over,
});

beforeEach(() => {
  data.loadHome.mockReset();
  data.loadHome.mockResolvedValue(home());
});

describe('Home screen', () => {
  it('shows the next 14 days with Pacific days and times', async () => {
    render(<HomeScreen />);
    const list = await screen.findByRole('list', { name: 'Next 14 days' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Tue, Nov 17');
    expect(items[0]).toHaveTextContent('5:00 PM');
    expect(items[0]).toHaveTextContent('Rehearsal: Full orchestra rehearsal');
    expect(items[1]).toHaveTextContent('Sectional');
  });

  it('shows open deadlines', async () => {
    render(<HomeScreen />);
    const list = await screen.findByRole('list', { name: 'Open deadlines' });
    expect(within(list).getByText(/Seating posted/)).toBeInTheDocument();
    expect(within(list).getByText(/Fri, Nov 13/)).toBeInTheDocument();
  });

  it("shows the next concert's warnings and links to the print list", async () => {
    render(<HomeScreen />);
    expect(await screen.findByText(/Placeholder Fall Concert/)).toBeInTheDocument();
    const list = screen.getByRole('list', { name: 'Warnings before copying' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Horn 2 has no person assigned.', 'Horn 1 has no OneDrive link.']);
    expect(screen.getByRole('link', { name: 'Open the folder print list' })).toHaveAttribute(
      'href',
      '#/print-list',
    );
  });

  it('shows only the first 8 warnings and counts the rest', async () => {
    const many = Array.from({ length: 11 }, (_, i) => ({
      type: 'unassigned-chair',
      chairId: String(i),
      message: `Chair ${i} has no person assigned.`,
    }));
    data.loadHome.mockResolvedValue(home({ warnings: many }));
    render(<HomeScreen />);
    const list = await screen.findByRole('list', { name: 'Warnings before copying' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(8);
    expect(screen.getByText('and 3 more on the folder print list')).toBeInTheDocument();
  });

  it('says so when nothing needs attention', async () => {
    data.loadHome.mockResolvedValue(
      home({ events: [], deadlines: [], concert: null, warnings: [] }),
    );
    render(<HomeScreen />);
    expect(await screen.findByText('Nothing on the calendar in the next 14 days.')).toBeVisible();
    expect(screen.getByText('No open deadlines.')).toBeVisible();
    expect(screen.getByText('No concert is coming up.')).toBeVisible();
  });

  it('says a concert with no warnings is ready', async () => {
    data.loadHome.mockResolvedValue(home({ warnings: [] }));
    render(<HomeScreen />);
    expect(await screen.findByText('Nothing to check before copying.')).toBeVisible();
  });

  it('pins the OneDrive link in a new tab and the templates link in the app', async () => {
    render(<HomeScreen />);
    const folder = await screen.findByRole('link', { name: /OneDrive Librarian folder/ });
    expect(folder).toHaveAttribute('href', 'https://example.org/librarian-folder');
    expect(folder).toHaveAttribute('target', '_blank');
    expect(folder).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: 'Templates' })).toHaveAttribute('href', '#/generators');
  });

  it('records how many collections it read, for the query-count test', async () => {
    const { container } = render(<HomeScreen />);
    await screen.findByRole('list', { name: 'Next 14 days' });
    expect(container.querySelector('[data-home-reads]')).toHaveAttribute('data-home-reads', '8');
  });

  it('shows a message when loading fails', async () => {
    data.loadHome.mockRejectedValue(new Error('offline'));
    render(<HomeScreen />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load');
  });

  it('loads once and keeps no listener', async () => {
    const { unmount } = render(<HomeScreen />);
    await screen.findByRole('list', { name: 'Next 14 days' });
    unmount();
    expect(data.loadHome).toHaveBeenCalledTimes(1);
  });
});
