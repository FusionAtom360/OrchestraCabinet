import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PeopleImport } from './PeopleImport';
import { buildXlsx } from '../core/xlsx.testkit';

const data = vi.hoisted(() => ({ savePeopleImport: vi.fn() }));
vi.mock('../data', () => data);

const existing = [
  {
    id: 'p1',
    firstName: 'Ann',
    lastName: 'Lee',
    displayName: 'Ann Lee',
    status: 'student',
    primaryInstrument: 'Violin',
    active: true,
  },
] as const;

const SHEET = [
  ['First name', 'Last name', 'Status', 'Instrument'],
  ['Ann', 'Lee', 'student', 'Violin'],
  ['Bo', 'Ray', 'student', 'Oboe'],
  ['Cy', 'Fox', 'wizard', 'Flute'],
];

function file(name: string, bytes: Uint8Array | string) {
  return new File([bytes as BlobPart], name);
}

beforeEach(() => {
  localStorage.clear();
  data.savePeopleImport.mockReset();
  data.savePeopleImport.mockResolvedValue({ saved: 1, failed: [] });
});

describe('People import', () => {
  it('previews adds, skips and an error, and saves only what can be saved', async () => {
    const onSaved = vi.fn();
    render(<PeopleImport people={[...existing]} onSaved={onSaved} />);
    await userEvent.upload(
      screen.getByLabelText('Spreadsheet file'),
      file('list.xlsx', buildXlsx(SHEET)),
    );

    expect(
      await screen.findByText(/1 to add, 0 to change, 1 unchanged or repeated, 1 with errors/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Unknown status "wizard"/)).toBeInTheDocument();
    expect(data.savePeopleImport).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Save 1 person' }));
    const saved = data.savePeopleImport.mock.calls[0]?.[0] as { action: string }[];
    expect(saved.map((i) => i.action)).toEqual(['skip', 'add', 'error']);
    expect(await screen.findByText('Imported 1 person.')).toBeInTheDocument();
    expect(onSaved).toHaveBeenCalled();
  });

  it('remembers the column choices for the next file, even when the columns move', async () => {
    render(<PeopleImport people={[]} onSaved={() => {}} />);
    const csv = 'Given,Family,Kind,Horn\nBo,Ray,student,Oboe\n';
    await userEvent.upload(screen.getByLabelText('Spreadsheet file'), file('a.csv', csv));
    await userEvent.selectOptions(screen.getByLabelText(/Column for First name/), 'Given');
    await userEvent.selectOptions(screen.getByLabelText(/Column for Last name/), 'Family');
    await userEvent.selectOptions(screen.getByLabelText(/Column for Status/), 'Kind');
    await userEvent.selectOptions(screen.getByLabelText(/Column for Primary instrument/), 'Horn');
    await userEvent.click(await screen.findByRole('button', { name: 'Save 1 person' }));
    await screen.findByText('Imported 1 person.');

    await userEvent.upload(
      screen.getByLabelText('Spreadsheet file'),
      file('b.csv', 'Horn,Kind,Family,Given\nOboe,student,Fox,Cy\n'),
    );
    expect(await screen.findByText(/1 to add/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Column for First name/)).toHaveValue('3');
  });

  it('says plainly when the file cannot be read', async () => {
    render(<PeopleImport people={[]} onSaved={() => {}} />);
    await userEvent.upload(screen.getByLabelText('Spreadsheet file'), file('x.xlsx', 'nope'), {
      applyAccept: false,
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(/Excel/);
  });

  it('does not offer to save when nothing can be saved', async () => {
    render(<PeopleImport people={[...existing]} onSaved={() => {}} />);
    await userEvent.upload(
      screen.getByLabelText('Spreadsheet file'),
      file('l.csv', 'First,Last,Status,Instrument\nAnn,Lee,student,Violin\n'),
    );
    expect(await screen.findByRole('button', { name: 'Save 0 people' })).toBeDisabled();
  });
});
