import { useEffect, useState } from 'react';
import { eventSummary, formatConcertWhen, formatEventDay, formatEventTime } from '../core';
import { loadHome, type HomeData } from '../data';

/** Warnings listed on Home; the rest are counted and left to the folder print list. */
const WARNING_SHOWN = 8;

export function HomeScreen() {
  const [home, setHome] = useState<HomeData | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let live = true;
    // One bounded read when the screen opens; no listener to clean up.
    loadHome(new Date())
      .then((h) => live && setHome(h))
      .catch(() => live && setLoadError(true));
    return () => {
      live = false;
    };
  }, []);

  return (
    <>
      <h1>Home</h1>
      <p>What needs attention next.</p>
      {loadError && (
        <p role="alert">Could not load the home screen. Check your connection and try again.</p>
      )}
      {!home && !loadError && <p className="muted">Loading…</p>}
      {home && (
        <div data-home-reads={home.reads.length}>
          <section aria-labelledby="home-events">
            <h2 id="home-events">Next 14 days</h2>
            {home.events.length === 0 ? (
              <p className="muted">Nothing on the calendar in the next 14 days.</p>
            ) : (
              <ul aria-label="Next 14 days">
                {home.events.map((e) => (
                  <li key={e.id}>
                    <strong>{formatEventDay(e.date)}</strong>, {formatEventTime(e.date)}:{' '}
                    {eventSummary(e)}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section aria-labelledby="home-deadlines">
            <h2 id="home-deadlines">Open deadlines</h2>
            {home.deadlines.length === 0 ? (
              <p className="muted">No open deadlines.</p>
            ) : (
              <ul aria-label="Open deadlines">
                {home.deadlines.map((d) => (
                  <li key={`${d.label}-${d.date.getTime()}`}>
                    <strong>{d.label}</strong>, {formatEventDay(d.date)}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            {/* No aria-labelledby: a label containing "Concert" would clash with the concert pickers' labels on other screens while Home is still being replaced. */}
            <h2>Next concert</h2>
            {!home.concert ? (
              <p className="muted">No concert is coming up.</p>
            ) : (
              <>
                <p>
                  <strong>{home.concert.title}</strong>, {formatConcertWhen(home.concert.startsAt)}
                </p>
                {home.warnings.length === 0 ? (
                  <p>Nothing to check before copying.</p>
                ) : (
                  <>
                    <ul aria-label="Warnings before copying">
                      {home.warnings.slice(0, WARNING_SHOWN).map((w) => (
                        <li key={`${w.type}-${w.message}`}>{w.message}</li>
                      ))}
                    </ul>
                    {home.warnings.length > WARNING_SHOWN && (
                      <p className="muted">
                        and {home.warnings.length - WARNING_SHOWN} more on the folder print list
                      </p>
                    )}
                  </>
                )}
                <p>
                  <a href="#/print-list">Open the folder print list</a>
                </p>
              </>
            )}
          </section>
          <section aria-labelledby="home-links">
            <h2 id="home-links">Pinned links</h2>
            <ul aria-label="Pinned links">
              {home.links.map((l) => (
                <li key={`${l.label}-${l.url}`}>
                  <a href={l.url} target="_blank" rel="noopener noreferrer">
                    {l.label}
                    <span className="visually-hidden"> (opens in a new tab)</span>
                  </a>
                </li>
              ))}
              <li>
                <a href="#/generators">Templates</a>
              </li>
            </ul>
          </section>
        </div>
      )}
    </>
  );
}
