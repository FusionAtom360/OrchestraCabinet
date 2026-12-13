import { useCallback, useEffect, useState } from 'react';
import {
  assignPerson,
  newChair,
  parseStandNumber,
  seatBlocker,
  seatKind,
  sectionsOf,
  sortChairs,
  withStandNumber,
  type ChairRow,
  type ConcertItem,
  type PersonRow,
} from '../core';
import { copySeatingBetween, listChairs, listConcerts, listPeople, saveChair } from '../data';

const SAVE_FAILED = 'That did not save. Check your connection and try again.';
const KIND_TEXT = { student: 'Student', professional: 'Professional', empty: 'Empty' } as const;

export function SeatingScreen() {
  const [concerts, setConcerts] = useState<ConcertItem[] | null>(null);
  const [people, setPeople] = useState<PersonRow[]>([]);
  const [concertId, setConcertId] = useState('');
  const [chairs, setChairs] = useState<ChairRow[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const [section, setSection] = useState('');
  const [copyFrom, setCopyFrom] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([listConcerts(), listPeople()])
      .then(([c, p]) => {
        if (!live) return;
        setConcerts(c);
        setPeople(p);
      })
      .catch(() => live && setLoadError(true));
    return () => {
      live = false;
    };
  }, []);

  const load = useCallback((id: string) => {
    setChairs(null);
    if (id === '') return;
    listChairs(id)
      .then(setChairs)
      .catch(() => setLoadError(true));
  }, []);

  function choose(id: string) {
    setConcertId(id);
    setCopyFrom('');
    setProblem('');
    setNotice('');
    load(id);
  }

  const personById = new Map(people.map((p) => [p.id, p]));

  async function store(chair: ChairRow, message: string) {
    if (!chairs) return;
    setProblem('');
    setNotice('');
    try {
      const { id, ...data } = chair;
      await saveChair(concertId, id, data);
      setChairs(sortChairs(chairs.map((c) => (c.id === id ? chair : c))));
      setNotice(message);
    } catch {
      setProblem(SAVE_FAILED);
    }
  }

  async function seat(chair: ChairRow, personId: string) {
    if (!chairs) return;
    const blocker = seatBlocker(chairs, chair.id, personId);
    if (blocker) {
      setNotice('');
      setProblem(blocker);
      return;
    }
    const who = personById.get(personId)?.displayName;
    await store(
      assignPerson(chair, personId),
      who ? `Seated ${who} in ${chair.label}.` : `${chair.label} is now empty.`,
    );
  }

  async function stand(chair: ChairRow, text: string) {
    const parsed = parseStandNumber(text);
    if (!parsed.ok) {
      setNotice('');
      setProblem(parsed.message);
      return;
    }
    if (parsed.value === chair.standNumber) return;
    await store(
      withStandNumber(chair, parsed.value),
      parsed.value === undefined
        ? `Removed the stand number from ${chair.label}.`
        : `${chair.label} is on stand ${parsed.value}.`,
    );
  }

  async function addChair() {
    if (!chairs) return;
    const name = section.trim();
    if (name === '') {
      setNotice('');
      setProblem('Enter a section, such as Horn or Violin I.');
      return;
    }
    setProblem('');
    setNotice('');
    const chair = newChair(chairs, name);
    try {
      const id = await saveChair(concertId, null, chair);
      setChairs(sortChairs([...chairs, { ...chair, id }]));
      setNotice(`Added ${chair.label}.`);
      setSection('');
    } catch {
      setProblem(SAVE_FAILED);
    }
  }

  async function copy() {
    setProblem('');
    setNotice('');
    setBusy(true);
    try {
      const result = await copySeatingBetween(copyFrom, concertId);
      if (!result.ok) {
        setProblem(result.message);
      } else {
        setNotice(`Copied ${result.count} chairs.`);
        load(concertId);
      }
    } catch {
      setProblem(SAVE_FAILED);
    }
    setBusy(false);
  }

  const activeOrSeated = (held: string | undefined) =>
    people.filter((p) => p.active || p.id === held);
  const otherConcerts = (concerts ?? []).filter((c) => c.id !== concertId);
  const sections = chairs ? sectionsOf(chairs) : [];

  return (
    <>
      <h1>Seating</h1>
      <p>Chairs by section and who sits in each. Changes save straight away.</p>
      {notice && <p role="status">{notice}</p>}
      {problem && <p role="alert">{problem}</p>}
      {loadError && (
        <p role="alert">Could not load the seating. Check your connection and try again.</p>
      )}
      <div className="history-filters">
        <div>
          <label htmlFor="seating-concert">Concert</label>
          <select id="seating-concert" value={concertId} onChange={(e) => choose(e.target.value)}>
            <option value="">Choose a concert</option>
            {(concerts ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>
      {concertId !== '' && chairs === null && !loadError && <p className="muted">Loading…</p>}
      {chairs && (
        <>
          {chairs.length === 0 && <p className="muted">No chairs yet. Add one below.</p>}
          {sections.map((name) => (
            <section key={name} aria-labelledby={`sec-${name}`}>
              <h2 id={`sec-${name}`}>{name}</h2>
              <table className="history-diff">
                <caption className="visually-hidden">{`${name} chairs`}</caption>
                <thead>
                  <tr>
                    <th scope="col">Chair</th>
                    <th scope="col">Person</th>
                    <th scope="col">Student or professional</th>
                    <th scope="col">Stand</th>
                  </tr>
                </thead>
                <tbody>
                  {chairs
                    .filter((c) => c.section === name)
                    .map((c) => (
                      <tr key={c.id}>
                        <th scope="row">{c.label}</th>
                        <td>
                          <select
                            aria-label={`Person for ${c.label}`}
                            value={c.personId ?? ''}
                            onChange={(e) => void seat(c, e.target.value)}
                          >
                            <option value="">Empty</option>
                            {activeOrSeated(c.personId).map((p) => (
                              <option key={p.id} value={p.id}>
                                {`${p.displayName} (${p.primaryInstrument})`}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td>
                          {KIND_TEXT[seatKind(c.personId ? personById.get(c.personId) : undefined)]}
                        </td>
                        <td>
                          <input
                            key={`${c.id}-${c.standNumber ?? ''}`}
                            aria-label={`Stand number for ${c.label}`}
                            inputMode="numeric"
                            size={4}
                            defaultValue={c.standNumber ?? ''}
                            onBlur={(e) => void stand(c, e.target.value)}
                          />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </section>
          ))}
          <h2>Add a chair</h2>
          <div className="history-filters">
            <div>
              <label htmlFor="seating-section">Section</label>
              <input
                id="seating-section"
                list="seating-sections"
                value={section}
                onChange={(e) => setSection(e.target.value)}
              />
              <datalist id="seating-sections">
                {sections.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            <button type="button" onClick={() => void addChair()}>
              Add chair
            </button>
          </div>
          {chairs.length === 0 && otherConcerts.length > 0 && (
            <>
              <h2>Copy seating</h2>
              <div className="history-filters">
                <div>
                  <label htmlFor="seating-copy">Copy seating from</label>
                  <select
                    id="seating-copy"
                    value={copyFrom}
                    onChange={(e) => setCopyFrom(e.target.value)}
                  >
                    <option value="">Choose a concert</option>
                    {otherConcerts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  disabled={copyFrom === '' || busy}
                  onClick={() => void copy()}
                >
                  Copy seating
                </button>
              </div>
            </>
          )}
        </>
      )}
    </>
  );
}
