import { useEffect, useState } from 'react';
import { hiringNeeds, type ChairRow, type ConcertItem } from '../core';
import { listChairs, listConcerts } from '../data';

export function HiringScreen() {
  const [concerts, setConcerts] = useState<ConcertItem[] | null>(null);
  const [concertId, setConcertId] = useState('');
  const [chairs, setChairs] = useState<ChairRow[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let live = true;
    listConcerts()
      .then((c) => live && setConcerts(c))
      .catch(() => live && setLoadError(true));
    return () => {
      live = false;
    };
  }, []);

  function choose(id: string) {
    setConcertId(id);
    setChairs(null);
    if (id === '') return;
    listChairs(id)
      .then(setChairs)
      .catch(() => setLoadError(true));
  }

  const needs = chairs ? hiringNeeds(chairs) : null;

  return (
    <>
      <h1>Hiring needs</h1>
      <p>Chairs with no person assigned, by section. Fill them on Seating.</p>
      {loadError && (
        <p role="alert">Could not load the chairs. Check your connection and try again.</p>
      )}
      <div className="history-filters">
        <div>
          <label htmlFor="hiring-concert">Concert</label>
          <select id="hiring-concert" value={concertId} onChange={(e) => choose(e.target.value)}>
            <option value="">Choose a concert</option>
            {(concerts ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
      </div>
      {concertId === '' && <p className="muted">Choose a concert to see its open chairs.</p>}
      {concertId !== '' && chairs === null && !loadError && <p className="muted">Loading…</p>}
      {chairs && needs && (
        <>
          {chairs.length === 0 ? (
            <p>This concert has no chairs yet. Add them on Seating.</p>
          ) : needs.total === 0 ? (
            <p>Every chair has a person.</p>
          ) : (
            <p role="status">
              {needs.total === 1
                ? '1 chair needs a person.'
                : `${needs.total} chairs need a person.`}
            </p>
          )}
          {needs.sections.map((s) => (
            <section key={s.section} aria-labelledby={`hire-${s.section}`}>
              <h2 id={`hire-${s.section}`}>{s.section}</h2>
              <p className="muted">{`${s.open} of ${s.size} open`}</p>
              <ul aria-label={`${s.section} open chairs`}>
                {s.chairs.map((c) => (
                  <li key={c.id}>{c.label}</li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </>
  );
}
