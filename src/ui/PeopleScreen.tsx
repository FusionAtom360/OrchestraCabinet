import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  PERSON_STATUSES,
  applyPersonEdit,
  filterPeople,
  instrumentsOf,
  newPersonFrom,
  sortPeople,
  type BlockedMessage,
  type PeopleFilter,
  type PersonColumn,
  type PersonRow,
  type PersonStatus,
} from '../core';
import { deletePerson, listPeople, savePerson } from '../data';
import { BlockedNotice } from './BlockedNotice';
import { PeopleImport } from './PeopleImport';

const COLUMNS: readonly [PersonColumn, string][] = [
  ['displayName', 'Display name'],
  ['firstName', 'First name'],
  ['lastName', 'Last name'],
  ['email', 'Email'],
  ['status', 'Status'],
  ['primaryInstrument', 'Primary instrument'],
  ['secondaryInstrument', 'Secondary instrument'],
  ['professionalDesignation', 'Professional designation'],
  ['active', 'Active'],
];

const statusLabel = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function PeopleScreen() {
  const [rows, setRows] = useState<PersonRow[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [filter, setFilter] = useState<PeopleFilter>({
    status: '',
    instrument: '',
    includeInactive: false,
  });
  const [sort, setSort] = useState<{ key: PersonColumn; direction: 'asc' | 'desc' }>({
    key: 'displayName',
    direction: 'asc',
  });
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');
  const [blocked, setBlocked] = useState<BlockedMessage | null>(null);
  const [draft, setDraft] = useState({
    firstName: '',
    lastName: '',
    status: 'student' as PersonStatus,
    primaryInstrument: '',
  });

  const [reloads, setReloads] = useState(0);
  useEffect(() => {
    let live = true;
    listPeople().then(
      (list) => live && setRows(list),
      () => live && setLoadError(true),
    );
    return () => {
      live = false;
    };
  }, [reloads]);

  const shown = useMemo(
    () => (rows ? sortPeople(filterPeople(rows, filter), sort.key, sort.direction) : []),
    [rows, filter, sort],
  );
  const instruments = useMemo(() => instrumentsOf(rows ?? []), [rows]);

  /** Applies one cell edit and saves it. Returns false when the cell must show the old value. */
  async function edit(row: PersonRow, field: PersonColumn, value: string | boolean) {
    setNotice('');
    setProblem('');
    const result = applyPersonEdit(row, field, value);
    if (!result.ok) {
      setProblem(result.message);
      return false;
    }
    try {
      await savePerson(row.id, result.person);
    } catch {
      setProblem(`Could not save ${row.displayName}. Check your connection and try again.`);
      return false;
    }
    setRows(
      (all) => all?.map((r) => (r.id === row.id ? { ...result.person, id: row.id } : r)) ?? all,
    );
    setNotice(`Saved ${result.person.displayName}.`);
    return true;
  }

  /** Deletes only a person no concert uses; otherwise says where they are used. */
  async function remove(row: PersonRow) {
    setNotice('');
    setProblem('');
    setBlocked(null);
    try {
      const result = await deletePerson(row.id, row.displayName);
      if (!result.ok) {
        setBlocked(result.blocked);
        return;
      }
      setRows((all) => all?.filter((r) => r.id !== row.id) ?? all);
      setNotice(`Deleted ${row.displayName}.`);
    } catch {
      setProblem(`Could not delete ${row.displayName}. Check your connection and try again.`);
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    setNotice('');
    setProblem('');
    const result = newPersonFrom(draft);
    if (!result.ok) {
      setProblem(result.message);
      return;
    }
    try {
      const id = await savePerson(null, result.person);
      setRows((all) => [...(all ?? []), { ...result.person, id }]);
      setNotice(`Added ${result.person.displayName}.`);
      setDraft({ ...draft, firstName: '', lastName: '', primaryInstrument: '' });
    } catch {
      setProblem('Could not add that person. Check your connection and try again.');
    }
  }

  function toggleSort(key: PersonColumn) {
    setSort((s) =>
      s.key === key
        ? { key, direction: s.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: 'asc' },
    );
  }

  return (
    <>
      <h1>People</h1>
      <p>Change a cell and move on to save it. Every change is kept in History.</p>
      {blocked && <BlockedNotice blocked={blocked} />}

      <form
        className="history-filters"
        aria-label="Add a person"
        onSubmit={(e) => void add(e)}
        noValidate
      >
        <div>
          <label htmlFor="new-first">First name</label>
          <input
            id="new-first"
            value={draft.firstName}
            onChange={(e) => setDraft({ ...draft, firstName: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="new-last">Last name</label>
          <input
            id="new-last"
            value={draft.lastName}
            onChange={(e) => setDraft({ ...draft, lastName: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="new-status">Status</label>
          <select
            id="new-status"
            value={draft.status}
            onChange={(e) => setDraft({ ...draft, status: e.target.value as PersonStatus })}
          >
            {PERSON_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="new-instrument">Instrument</label>
          <input
            id="new-instrument"
            value={draft.primaryInstrument}
            onChange={(e) => setDraft({ ...draft, primaryInstrument: e.target.value })}
          />
        </div>
        <button type="submit">Add person</button>
      </form>

      {rows && <PeopleImport people={rows} onSaved={() => setReloads((n) => n + 1)} />}

      <div className="history-filters">
        <div>
          <label htmlFor="filter-status">Filter by status</label>
          <select
            id="filter-status"
            value={filter.status}
            onChange={(e) => setFilter({ ...filter, status: e.target.value as PersonStatus | '' })}
          >
            <option value="">All</option>
            {PERSON_STATUSES.map((s) => (
              <option key={s} value={s}>
                {statusLabel(s)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-instrument">Filter by instrument</label>
          <select
            id="filter-instrument"
            value={filter.instrument}
            onChange={(e) => setFilter({ ...filter, instrument: e.target.value })}
          >
            <option value="">All</option>
            {instruments.map((i) => (
              <option key={i} value={i}>
                {i}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="filter-inactive">
            <input
              id="filter-inactive"
              type="checkbox"
              checked={filter.includeInactive}
              onChange={(e) => setFilter({ ...filter, includeInactive: e.target.checked })}
            />{' '}
            Show inactive people
          </label>
        </div>
      </div>

      {notice && <p role="status">{notice}</p>}
      {problem && <p role="alert">{problem}</p>}
      {loadError && <p role="alert">Could not load people. Check your connection and try again.</p>}
      {rows === null && !loadError && <p className="muted">Loading…</p>}
      {rows && (
        <>
          <p className="muted">
            Showing {shown.length} of {rows.length} people.
          </p>
          <div className="people-grid">
            <table className="history-diff">
              <caption className="visually-hidden">People in the orchestra</caption>
              <thead>
                <tr>
                  {COLUMNS.map(([key, label]) => (
                    <th
                      key={key}
                      scope="col"
                      aria-sort={
                        sort.key === key
                          ? sort.direction === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : undefined
                      }
                    >
                      <button
                        type="button"
                        aria-label={`Sort by ${label}`}
                        onClick={() => toggleSort(key)}
                      >
                        {label}
                      </button>
                    </th>
                  ))}
                  <th scope="col">Delete</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <PersonLine key={r.id} row={r} onEdit={edit} onDelete={remove} />
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

function PersonLine({
  row,
  onEdit,
  onDelete,
}: {
  row: PersonRow;
  onEdit: (row: PersonRow, field: PersonColumn, value: string | boolean) => Promise<boolean>;
  onDelete: (row: PersonRow) => void;
}) {
  return (
    <tr className={row.active ? undefined : 'people-inactive'}>
      {COLUMNS.map(([key, label]) => {
        const name = `${label} for ${row.displayName}`;
        if (key === 'active') {
          return (
            <td key={key}>
              <input
                type="checkbox"
                aria-label={`Active: ${row.displayName}`}
                checked={row.active}
                onChange={(e) => void onEdit(row, 'active', e.target.checked)}
              />
            </td>
          );
        }
        if (key === 'status') {
          return (
            <td key={key}>
              <select
                aria-label={name}
                value={row.status}
                onChange={(e) => void onEdit(row, 'status', e.target.value)}
              >
                {PERSON_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {statusLabel(s)}
                  </option>
                ))}
              </select>
            </td>
          );
        }
        return (
          <td key={key}>
            <TextCell
              label={name}
              value={String(row[key] ?? '')}
              onCommit={(v) => onEdit(row, key, v)}
            />
          </td>
        );
      })}
      <td>
        <button
          type="button"
          aria-label={`Delete ${row.displayName}`}
          onClick={() => onDelete(row)}
        >
          Delete
        </button>
      </td>
    </tr>
  );
}

function TextCell({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: string;
  onCommit: (value: string) => Promise<boolean>;
}) {
  const [text, setText] = useState(value);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follow the saved value
    setText(value);
  }, [value]);
  return (
    <input
      aria-label={label}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        if (text.trim() === value) return;
        void onCommit(text).then((ok) => {
          if (!ok) setText(value);
        });
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}
