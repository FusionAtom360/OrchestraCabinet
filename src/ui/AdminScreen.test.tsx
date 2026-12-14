import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminScreen } from './AdminScreen';

const data = vi.hoisted(() => ({
  listUsers: vi.fn(),
  addUser: vi.fn(),
  changeRole: vi.fn(),
  removeUser: vi.fn(),
  getPinnedLinks: vi.fn(),
  savePinnedLinks: vi.fn(),
}));
vi.mock('../data', () => data);

const me = { email: 'kim@example.com', role: 'admin' as const };
const users = [me, { email: 'ed@example.com', role: 'editor' as const }];

beforeEach(() => {
  Object.values(data).forEach((fn) => fn.mockReset());
  data.listUsers.mockResolvedValue(users);
  data.getPinnedLinks.mockResolvedValue([]);
});

describe('Admin screen', () => {
  it('lists everyone with their role', async () => {
    render(<AdminScreen user={me} />);
    const row = (await screen.findByText('ed@example.com')).closest('tr')!;
    expect(within(row).getByLabelText('Role for ed@example.com')).toHaveValue('editor');
  });

  it('adds a user with the chosen role and reloads the list', async () => {
    data.addUser.mockResolvedValue(undefined);
    render(<AdminScreen user={me} />);
    await screen.findByText('ed@example.com');
    await userEvent.type(screen.getByLabelText('Email address'), 'New@Example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Add user' }));
    expect(data.addUser).toHaveBeenCalledWith('new@example.com', 'editor');
    expect(await screen.findByRole('status')).toHaveTextContent('new@example.com');
    expect(data.listUsers).toHaveBeenCalledTimes(2);
  });

  it('rejects a bad address without writing', async () => {
    render(<AdminScreen user={me} />);
    await screen.findByText('ed@example.com');
    await userEvent.type(screen.getByLabelText('Email address'), 'nope');
    await userEvent.click(screen.getByRole('button', { name: 'Add user' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/valid email/i);
    expect(data.addUser).not.toHaveBeenCalled();
  });

  it('changes a role', async () => {
    data.changeRole.mockResolvedValue(undefined);
    render(<AdminScreen user={me} />);
    await userEvent.selectOptions(await screen.findByLabelText('Role for ed@example.com'), 'admin');
    expect(data.changeRole).toHaveBeenCalledWith('ed@example.com', 'admin');
  });

  it('removes a user', async () => {
    data.removeUser.mockResolvedValue(undefined);
    render(<AdminScreen user={me} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove ed@example.com' }));
    expect(data.removeUser).toHaveBeenCalledWith('ed@example.com');
  });

  it('shows the refusal when removing the last admin', async () => {
    data.listUsers.mockResolvedValue([me]);
    data.removeUser.mockRejectedValue(
      new Error('This is the last admin. Make someone else an admin first.'),
    );
    render(<AdminScreen user={me} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove kim@example.com' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/last admin/i);
  });
});
