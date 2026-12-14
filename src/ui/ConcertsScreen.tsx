import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  EMPTY_CONCERT_FORM,
  concertFromForm,
  formFromConcert,
  formatConcertWhen,
  isActive,
  moveItem,
  programFromItems,
  programItems,
  type Concert,
  type ConcertForm,
  type ConcertItem,
  type ProgramItem,
} from '../core';
import { listConcerts, listPieces, saveConcert, type PieceRow } from '../data';

const SAVE_FAILED = 'That did not save. Check your connection and try again.';

function plainConcert(row: ConcertItem): Concert {
  const concert: Concert & { id?: string } = { ...row };
  delete concert.id;
  return concert;
}

function ConcertFormView({
  initial,
  title,
  onSubmit,
  onCancel,
}: {
  initial: ConcertForm;
  title: string;
  onSubmit: (form: ConcertForm) => Promise<string[]>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<string[]>([]);
  const set = (patch: Partial<ConcertForm>) => setForm({ ...form, ...patch });
  async function submit(event: FormEvent) {
    event.preventDefault();
    setErrors(await onSubmit(form));
  }
  return (
    <form className="history-filters" onSubmit={(e) => void submit(e)} noValidate>
      <h2 style={{ width: '100%' }}>{title}</h2>
      <div>
        <label htmlFor="concert-title">Title</label>
        <input
          id="concert-title"
          value={form.title}
          onChange={(e) => set({ title: e.target.value })}
        />
      </div>
      <div>
        <label htmlFor="concert-semester">Semester</label>
        <input
          id="concert-semester"
          value={form.semester}
          onChange={(e) => set({ semester: e.target.value })}
        />
      </div>
      <div>
        <label htmlFor="concert-venue">Venue</label>
        <input
          id="concert-venue"
          value={form.venue}
          onChange={(e) => set({ venue: e.target.value })}
        />
      </div>
      <div>
        <label htmlFor="concert-date">Concert date</label>
        <input
          id="concert-date"
          type="date"
          value={form.date}
          onChange={(e) => set({ date: e.target.value })}
        />
      </div>
      <div>
        <label htmlFor="concert-time">Concert time (Pacific)</label>
        <input
          id="concert-time"
          type="time"
          value={form.time}
          onChange={(e) => set({ time: e.target.value })}
        />
      </div>
      <div>
        <label htmlFor="concert-dress-date">Dress rehearsal date</label>
        <input
          id="concert-dress-date"
          type="date"
          value={form.dressDate}
          onChange={(e) => set({ dressDate: e.target.value })}
        />
      </div>
      <div>
        <label htmlFor="concert-dress-time">Dress rehearsal time (Pacific)</label>
        <input
          id="concert-dress-time"
          type="time"
          value={form.dressTime}
          onChange={(e) => set({ dressTime: e.target.value })}
        />
      </div>
      <fieldset style={{ width: '100%' }}>
        <legend>Rehearsals</legend>
        {form.rehearsals.map((r, i) => (
          <div key={i} className="history-filters">
            <div>
              <label htmlFor={`rehearsal-date-${i}`}>{`Rehearsal ${i + 1} date`}</label>
              <input
                id={`rehearsal-date-${i}`}
                type="date"
                value={r.date}
                onChange={(e) =>
                  set({
                    rehearsals: form.rehearsals.map((x, j) =>
                      j === i ? { ...x, date: e.target.value } : x,
                    ),
                  })
                }
              />
            </div>
            <div>
              <label htmlFor={`rehearsal-time-${i}`}>{`Rehearsal ${i + 1} time (Pacific)`}</label>
              <input
                id={`rehearsal-time-${i}`}
                type="time"
                value={r.time}
                onChange={(e) =>
                  set({
                    rehearsals: form.rehearsals.map((x, j) =>
                      j === i ? { ...x, time: e.target.value } : x,
                    ),
                  })
                }
              />
            </div>
            <button
              type="button"
              onClick={() => set({ rehearsals: form.rehearsals.filter((_, j) => j !== i) })}
            >
              {`Remove rehearsal ${i + 1}`}
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => set({ rehearsals: [...form.rehearsals, { date: '', time: '' }] })}
        >
          Add rehearsal
        </button>
      </fieldset>
      <fieldset style={{ width: '100%' }}>
        <legend>Deadlines</legend>
        {form.deadlines.map((d, i) => (
          <div key={i} className="history-filters">
            <div>
              <label htmlFor={`deadline-label-${i}`}>{`Deadline ${i + 1} label`}</label>
              <input
                id={`deadline-label-${i}`}
                value={d.label}
                onChange={(e) =>
                  set({
                    deadlines: form.deadlines.map((x, j) =>
                      j === i ? { ...x, label: e.target.value } : x,
                    ),
                  })
                }
              />
            </div>
            <div>
              <label htmlFor={`deadline-date-${i}`}>{`Deadline ${i + 1} date`}</label>
              <input
                id={`deadline-date-${i}`}
                type="date"
                value={d.date}
                onChange={(e) =>
                  set({
                    deadlines: form.deadlines.map((x, j) =>
                      j === i ? { ...x, date: e.target.value } : x,
                    ),
                  })
                }
              />
            </div>
            <div>
              <label htmlFor={`deadline-time-${i}`}>{`Deadline ${i + 1} time (Pacific)`}</label>
              <input
                id={`deadline-time-${i}`}
                type="time"
                value={d.time}
                onChange={(e) =>
                  set({
                    deadlines: form.deadlines.map((x, j) =>
                      j === i ? { ...x, time: e.target.value } : x,
                    ),
                  })
                }
              />
            </div>
            <button
              type="button"
              onClick={() => set({ deadlines: form.deadlines.filter((_, j) => j !== i) })}
            >
              {`Remove deadline ${i + 1}`}
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => set({ deadlines: [...form.deadlines, { label: '', date: '', time: '' }] })}
        >
          Add deadline
        </button>
      </fieldset>
      <div style={{ width: '100%' }}>
        <label htmlFor="concert-program-text">Program text</label>
        <textarea
          id="concert-program-text"
          rows={5}
          style={{ width: '100%', maxWidth: '40rem' }}
          value={form.programText}
          onChange={(e) => set({ programText: e.target.value })}
        />
      </div>
      <button type="submit">Save concert</button>
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
      {errors.length > 0 && (
        <ul role="alert" style={{ width: '100%' }}>
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </form>
  );
}

export function ConcertsScreen() {
  const [concerts, setConcerts] = useState<ConcertItem[] | null>(null);
  const [pieces, setPieces] = useState<PieceRow[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState<'new' | 'edit' | null>(null);
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [pick, setPick] = useState('');

  const reload = useCallback(async () => {
    try {
      const [rows, library] = await Promise.all([listConcerts(), listPieces()]);
      setConcerts(rows);
      setPieces(library);
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the concerts once on open
    void reload();
  }, [reload]);

  const selected = concerts?.find((c) => c.id === selectedId) ?? null;
  const pieceTitle = (id: string) => pieces.find((p) => p.id === id)?.title ?? 'Unknown piece';
  const items = selected ? programItems(selected.programOrder, selected.intermissionAfter) : [];
  const itemName = (item: ProgramItem) =>
    item.kind === 'intermission' ? 'Intermission' : pieceTitle(item.pieceId);

  function choose(id: string) {
    setSelectedId(id);
    setEditing(null);
    setNotice('');
    setProblem('');
  }

  async function submitConcert(form: ConcertForm): Promise<string[]> {
    const result = concertFromForm(
      form,
      editing === 'edit' && selected
        ? {
            programOrder: selected.programOrder,
            intermissionAfter: selected.intermissionAfter ?? null,
          }
        : { programOrder: [], intermissionAfter: null },
    );
    if (!result.ok) return result.errors;
    try {
      const id = await saveConcert(editing === 'edit' ? selectedId : null, result.data);
      setNotice(`Saved ${result.data.title}.`);
      setEditing(null);
      await reload();
      if (editing === 'new') setSelectedId(id);
      return [];
    } catch {
      return [SAVE_FAILED];
    }
  }

  // Saves the program as soon as it changes, so a reload shows the same order.
  async function saveProgram(next: ProgramItem[], message: string) {
    if (!selected) return;
    setNotice('');
    setProblem('');
    try {
      await saveConcert(selected.id, { ...plainConcert(selected), ...programFromItems(next) });
      setConcerts(
        (rows) =>
          rows?.map((c) => (c.id === selected.id ? { ...c, ...programFromItems(next) } : c)) ??
          null,
      );
      setNotice(message);
    } catch {
      setProblem(SAVE_FAILED);
    }
  }

  function move(from: number, to: number) {
    const next = moveItem(items, from, to);
    if (next === items) return;
    const name = itemName(items[from] as ProgramItem);
    void saveProgram(next, `Moved ${name} to position ${to + 1} of ${items.length}.`);
  }

  const used = new Set(selected?.programOrder ?? []);
  const available = pieces.filter((p) => !used.has(p.id) && isActive(p));
  const hasIntermission = items.some((i) => i.kind === 'intermission');

  return (
    <>
      <h1>Concerts</h1>
      <p>Concerts, their dates and deadlines, and the order of the program.</p>
      {notice && <p role="status">{notice}</p>}
      {problem && <p role="alert">{problem}</p>}
      {loadError && (
        <p role="alert">Could not load the concerts. Check your connection and try again.</p>
      )}
      <div className="history-filters">
        <button
          type="button"
          onClick={() => {
            setEditing('new');
            setNotice('');
          }}
        >
          Add concert
        </button>
      </div>
      {editing === 'new' && (
        <ConcertFormView
          initial={EMPTY_CONCERT_FORM}
          title="New concert"
          onSubmit={submitConcert}
          onCancel={() => setEditing(null)}
        />
      )}
      {concerts === null && !loadError && <p className="muted">Loading…</p>}
      {concerts && (
        <table className="history-diff">
          <caption className="visually-hidden">Concerts, newest first</caption>
          <thead>
            <tr>
              <th scope="col">Concert</th>
              <th scope="col">Semester</th>
              <th scope="col">When (Pacific time)</th>
              <th scope="col">Venue</th>
            </tr>
          </thead>
          <tbody>
            {concerts.map((c) => (
              <tr key={c.id}>
                <th scope="row">
                  <button
                    type="button"
                    aria-pressed={c.id === selectedId}
                    onClick={() => choose(c.id)}
                  >
                    {c.title}
                  </button>
                </th>
                <td>{c.semester}</td>
                <td>{formatConcertWhen(c.startsAt)}</td>
                <td>{c.venue}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {concerts && concerts.length === 0 && <p className="muted">No concerts yet.</p>}
      {selected && (
        <section aria-labelledby="concert-heading">
          <h2 id="concert-heading">{selected.title}</h2>
          <p>
            {selected.semester} · {selected.venue} · {formatConcertWhen(selected.startsAt)}
          </p>
          {selected.dressRehearsalDate && (
            <p>Dress rehearsal: {formatConcertWhen(selected.dressRehearsalDate)}</p>
          )}
          {selected.rehearsalDates.length > 0 && (
            <>
              <h3>Rehearsals</h3>
              <ul>
                {selected.rehearsalDates.map((d) => (
                  <li key={d.toISOString()}>{formatConcertWhen(d)}</li>
                ))}
              </ul>
            </>
          )}
          {selected.deadlines.length > 0 && (
            <>
              <h3>Deadlines</h3>
              <ul>
                {selected.deadlines.map((d) => (
                  <li key={`${d.label}${d.date.toISOString()}`}>
                    {d.label}: {formatConcertWhen(d.date)}
                  </li>
                ))}
              </ul>
            </>
          )}
          {selected.programText && <p>{selected.programText}</p>}
          <button type="button" onClick={() => setEditing('edit')}>
            Edit details
          </button>
          {editing === 'edit' && (
            <ConcertFormView
              initial={formFromConcert(selected)}
              title={`Edit ${selected.title}`}
              onSubmit={submitConcert}
              onCancel={() => setEditing(null)}
            />
          )}
          <h3>Program</h3>
          <p className="muted">
            Drag a row to reorder it, or use the Move up and Move down buttons. Changes save
            straight away.
          </p>
          {items.length === 0 && <p className="muted">No pieces in the program yet.</p>}
          <ol aria-label="Program order" style={{ listStyle: 'none', padding: 0 }}>
            {items.map((item, i) => {
              const name = itemName(item);
              return (
                <li
                  key={`${i}-${name}`}
                  data-title={name}
                  draggable
                  onDragStart={(e) => {
                    setDragFrom(i);
                    e.dataTransfer?.setData('text/plain', String(i));
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragFrom !== null) move(dragFrom, i);
                    setDragFrom(null);
                  }}
                  onDragEnd={() => setDragFrom(null)}
                  style={{
                    display: 'flex',
                    gap: '0.5rem',
                    alignItems: 'center',
                    padding: '0.4rem 0.6rem',
                    marginBottom: '0.25rem',
                    border: '1px solid #c9ccd1',
                    background: item.kind === 'intermission' ? '#F6F5F1' : '#fff',
                    cursor: 'grab',
                    fontStyle: item.kind === 'intermission' ? 'italic' : undefined,
                  }}
                >
                  <span style={{ flex: 1 }}>
                    {item.kind === 'intermission' ? 'Intermission' : `${i + 1}. ${name}`}
                  </span>
                  <button
                    type="button"
                    aria-label={`Move ${name} up`}
                    disabled={i === 0}
                    onClick={() => move(i, i - 1)}
                  >
                    Move up
                  </button>
                  <button
                    type="button"
                    aria-label={`Move ${name} down`}
                    disabled={i === items.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    Move down
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${name}`}
                    onClick={() =>
                      void saveProgram(
                        items.filter((_, j) => j !== i),
                        `Removed ${name} from the program.`,
                      )
                    }
                  >
                    Remove
                  </button>
                </li>
              );
            })}
          </ol>
          <div className="history-filters">
            <div>
              <label htmlFor="program-add">Piece to add</label>
              <select id="program-add" value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">Choose a piece</option>
                {available.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={pick === ''}
              onClick={() => {
                void saveProgram(
                  [...items, { kind: 'piece', pieceId: pick }],
                  `Added ${pieceTitle(pick)} to the program.`,
                );
                setPick('');
              }}
            >
              Add to program
            </button>
            {!hasIntermission && (
              <button
                type="button"
                onClick={() =>
                  void saveProgram([...items, { kind: 'intermission' }], 'Added an intermission.')
                }
              >
                Add intermission
              </button>
            )}
          </div>
        </section>
      )}
    </>
  );
}
