import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PinnedLinksEditor } from './PinnedLinksEditor';

const data = vi.hoisted(() => ({ getPinnedLinks: vi.fn(), savePinnedLinks: vi.fn() }));
vi.mock('../data', () => data);

beforeEach(() => {
  Object.values(data).forEach((fn) => fn.mockReset());
  data.getPinnedLinks.mockResolvedValue([
    { label: 'OneDrive Librarian folder', url: 'https://example.org/librarian-folder' },
  ]);
  data.savePinnedLinks.mockResolvedValue(undefined);
});

describe('Pinned links editor', () => {
  it('shows the current links with a label and a URL field each', async () => {
    render(<PinnedLinksEditor />);
    expect(await screen.findByLabelText('Label for link 1')).toHaveValue(
      'OneDrive Librarian folder',
    );
    expect(screen.getByLabelText('Web address for link 1')).toHaveValue(
      'https://example.org/librarian-folder',
    );
  });

  it('saves a changed URL', async () => {
    render(<PinnedLinksEditor />);
    const url = await screen.findByLabelText('Web address for link 1');
    await userEvent.clear(url);
    await userEvent.type(url, 'https://onedrive.example/real');
    await userEvent.click(screen.getByRole('button', { name: 'Save pinned links' }));
    expect(data.savePinnedLinks).toHaveBeenCalledWith([
      { label: 'OneDrive Librarian folder', url: 'https://onedrive.example/real' },
    ]);
    expect(await screen.findByRole('status')).toHaveTextContent('Saved');
  });

  it('refuses an address that is not https, without saving', async () => {
    render(<PinnedLinksEditor />);
    const url = await screen.findByLabelText('Web address for link 1');
    await userEvent.clear(url);
    await userEvent.type(url, 'http://insecure.example');
    await userEvent.click(screen.getByRole('button', { name: 'Save pinned links' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('https://');
    expect(data.savePinnedLinks).not.toHaveBeenCalled();
  });

  it('adds and removes a link', async () => {
    render(<PinnedLinksEditor />);
    await screen.findByLabelText('Label for link 1');
    await userEvent.click(screen.getByRole('button', { name: 'Add link' }));
    await userEvent.type(screen.getByLabelText('Label for link 2'), 'Handbook');
    await userEvent.type(screen.getByLabelText('Web address for link 2'), 'https://h.example');
    await userEvent.click(screen.getByRole('button', { name: 'Remove link 1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save pinned links' }));
    expect(data.savePinnedLinks).toHaveBeenCalledWith([
      { label: 'Handbook', url: 'https://h.example' },
    ]);
  });

  it('shows why a save failed', async () => {
    data.savePinnedLinks.mockRejectedValue(new Error('denied'));
    render(<PinnedLinksEditor />);
    await screen.findByLabelText('Label for link 1');
    await userEvent.click(screen.getByRole('button', { name: 'Save pinned links' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('could not be saved');
  });
});
