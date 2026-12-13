import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  buildIcs,
  EVENT_TYPES,
  eventSummary,
  eventTypeLabel,
  formatEventTime,
  icsFileName,
  monthGrid,
  pacificDayKey,
  pacificInputs,
  pacificMonthRange,
  parsePacificInput,
  type CalendarEvent,
  type CalendarItem,
} from '../core';
import {
  deleteEvent,
  listConcertEvents,
  listConcertOptions,
  listEventsInRange,
  saveEvent,
  type ConcertOption,
} from '../data';
import { downloadTextFile } from './download';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT_MONTHS = MONTH_NAMES.map((m) => m.slice(0, 3));

interface Draft {
  id?: string;
  type: CalendarEvent['type'];
  date: string;
  time: string;
  concertId: string;
  description: string;
}

const EMPTY: Draft = { type: 'rehearsal', date: '', time: '', concertId: '', description: '' };

function draftFrom(item: CalendarItem): Draft {
  const { date, time } = pacificInputs(item.date);
  return {
    id: item.id,
    type: item.type,
    date,
    time,
    concertId: item.concertId ?? '',
    description: item.description ?? '',
  };
}

/** "Dec 5" for a day key "2026-12-05". */
function shortDay(key: string): string {
  const [, month, day] = key.split('-').map(Number) as [number, number, number];
  return `${SHORT_MONTHS[month - 1]} ${day}`;
}

function startMonth(today: Date): { year: number; month: number } {
  const [year, month] = pacificDayKey(today).split('-').map(Number) as [number, number];
  return { year, month };
}

export function CalendarScreen({ today }: { today?: Date }) {
  const [{ year, month }, setMonth] = useState(() => startMonth(today ?? new Date()));
  const [view, setView] = useState<'month' | 'list'>('month');
  const [events, setEvents] = useState<CalendarItem[]>([]);
  const [concerts, setConcerts] = useState<ConcertOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [wholeConcert, setWholeConcert] = useState('');
  const [busy, setBusy] = useState(false);
  const request = useRef(0);

  // One bounded read per visible month. Changing the month, or saving, bumps `reads`; nothing else
  // re-reads. The screen starts in the loading state, so the effect sets nothing before the read.
  const [reads, setReads] = useState(0);
  useEffect(() => {
    const mine = ++request.current;
    const { start, end } = pacificMonthRange(year, month);
    listEventsInRange(start, end)
      .then((result) => {
        if (mine !== request.current) return;
        setEvents(result);
        setLoading(false);
      })
      .catch(() => {
        if (mine !== request.current) return;
        setLoadError(true);
        setLoading(false);
      });
  }, [year, month, reads]);

  const reload = () => {
    setLoading(true);
    setLoadError(false);
    setReads((n) => n + 1);
  };

  useEffect(() => {
    listConcertOptions()
      .then(setConcerts)
      .catch(() => setConcerts([]));
  }, []);

  function shift(by: number) {
    const index = year * 12 + (month - 1) + by;
    setLoading(true);
    setLoadError(false);
    setMonth({ year: Math.floor(index / 12), month: (index % 12) + 1 });
  }

  function edit(item: CalendarItem) {
    setDraft(draftFrom(item));
    setFormError('');
    setNotice('');
    setConfirmDelete(false);
  }

  function reset() {
    setDraft(EMPTY);
    setFormError('');
    setConfirmDelete(false);
  }

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setNotice('');
    const date = parsePacificInput(draft.date, draft.time);
    if (!date) {
      setFormError('Enter a date and a time (Pacific) for the event.');
      return;
    }
    setFormError('');
    setBusy(true);
    try {
      await saveEvent(
        {
          type: draft.type,
          date,
          concertId: draft.concertId || undefined,
          description: draft.description,
        },
        draft.id,
      );
      setNotice('Saved.');
      setDraft(EMPTY);
      reload();
    } catch {
      setFormError('Could not save the event. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!draft.id) return;
    setBusy(true);
    try {
      await deleteEvent(draft.id);
      setNotice('Event deleted.');
      setDraft(EMPTY);
      setConfirmDelete(false);
      reload();
    } catch {
      setFormError('Could not delete the event. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  function downloadOne() {
    const item = events.find((e) => e.id === draft.id);
    if (!item) return;
    downloadTextFile(icsFileName(item), buildIcs([item], new Date()), 'text/calendar');
  }

  async function downloadConcert() {
    const concert = concerts.find((c) => c.id === wholeConcert);
    if (!concert) return;
    setNotice('');
    setFormError('');
    try {
      const items = await listConcertEvents(concert.id);
      if (items.length === 0) {
        setFormError(`${concert.title} has no events yet. Add some first.`);
        return;
      }
      downloadTextFile(icsFileName(concert.title), buildIcs(items, new Date()), 'text/calendar');
    } catch {
      setFormError('Could not load that concert. Check your connection and try again.');
    }
  }

  const byDay = new Map<string, CalendarItem[]>();
  for (const e of events) {
    const key = pacificDayKey(e.date);
    byDay.set(key, [...(byDay.get(key) ?? []), e]);
  }
  const title = `${MONTH_NAMES[month - 1]} ${year}`;
  const editing = draft.id !== undefined;

  const chip = (e: CalendarItem) => (
    <button
      type="button"
      className={`calendar-event calendar-event--${e.type}`}
      onClick={() => edit(e)}
    >
      <span className="calendar-event__time">{formatEventTime(e.date)}</span>{' '}
      <span>{eventSummary(e)}</span>
    </button>
  );

  return (
    <>
      <h1>Calendar</h1>
      <p>
        Concerts, rehearsals, sectionals and deadlines. Times are Pacific. “Add to Outlook”
        downloads a file that Outlook opens; it does not stay in sync if you change an event later.
      </p>
      <div className="calendar-bar">
        <button type="button" aria-label="Previous month" onClick={() => shift(-1)}>
          ‹
        </button>
        <h2>{title}</h2>
        <button type="button" aria-label="Next month" onClick={() => shift(1)}>
          ›
        </button>
        <div role="group" aria-label="View">
          <button type="button" aria-pressed={view === 'month'} onClick={() => setView('month')}>
            Month
          </button>
          <button type="button" aria-pressed={view === 'list'} onClick={() => setView('list')}>
            List
          </button>
        </div>
      </div>
      {loadError && (
        <p role="alert">Could not load the calendar. Check your connection and try again.</p>
      )}
      {loading && <p className="muted">Loading…</p>}
      {view === 'month' ? (
        <div
          className="calendar-scroll"
          tabIndex={0}
          role="region"
          aria-label={`${title}, scrollable`}
        >
          <table className="calendar-grid" aria-label={title}>
            <thead>
              <tr>
                {WEEKDAYS.map((d) => (
                  <th key={d} scope="col">
                    <abbr title={d}>{d.slice(0, 3)}</abbr>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {monthGrid(year, month).map((week) => (
                <tr key={week[0]!.key}>
                  {week.map((day) => (
                    <td key={day.key} className={day.inMonth ? undefined : 'calendar-outside'}>
                      {day.inMonth && (
                        <>
                          <span className="calendar-day">{day.day}</span>
                          {(byDay.get(day.key) ?? []).map((e) => (
                            <div key={e.id}>{chip(e)}</div>
                          ))}
                        </>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {!loading && !loadError && events.length === 0 && <p>Nothing scheduled this month.</p>}
          <ul className="calendar-list">
            {events.map((e) => (
              <li key={e.id}>
                <strong>{shortDay(pacificDayKey(e.date))}</strong> {chip(e)}
              </li>
            ))}
          </ul>
        </>
      )}

      {notice && <p role="status">{notice}</p>}
      {formError && <p role="alert">{formError}</p>}

      <h2>{editing ? 'Edit event' : 'New event'}</h2>
      <form className="calendar-form" onSubmit={(e) => void submit(e)}>
        <div>
          <label htmlFor="event-type">Type</label>
          <select
            id="event-type"
            value={draft.type}
            onChange={(e) => set('type', e.target.value as CalendarEvent['type'])}
          >
            {EVENT_TYPES.map((t) => (
              <option key={t} value={t}>
                {eventTypeLabel(t)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="event-date">Date</label>
          <input
            id="event-date"
            type="date"
            value={draft.date}
            onChange={(e) => set('date', e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="event-time">Time (Pacific)</label>
          <input
            id="event-time"
            type="time"
            value={draft.time}
            onChange={(e) => set('time', e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="event-concert">Concert</label>
          <select
            id="event-concert"
            value={draft.concertId}
            onChange={(e) => set('concertId', e.target.value)}
          >
            <option value="">None</option>
            {concerts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="event-description">Description</label>
          <input
            id="event-description"
            type="text"
            value={draft.description}
            onChange={(e) => set('description', e.target.value)}
          />
        </div>
        <div className="calendar-actions">
          <button type="submit" disabled={busy}>
            {editing ? 'Save changes' : 'Add event'}
          </button>
          {editing && (
            <>
              <button type="button" onClick={downloadOne}>
                Add to Outlook
              </button>
              <button type="button" onClick={reset}>
                Cancel
              </button>
              {confirmDelete ? (
                <button type="button" disabled={busy} onClick={() => void remove()}>
                  Yes, delete this event
                </button>
              ) : (
                <button type="button" onClick={() => setConfirmDelete(true)}>
                  Delete event
                </button>
              )}
            </>
          )}
        </div>
      </form>

      <h2>Whole concert</h2>
      <div className="calendar-form">
        <div>
          <label htmlFor="whole-concert">Whole concert</label>
          <select
            id="whole-concert"
            value={wholeConcert}
            onChange={(e) => setWholeConcert(e.target.value)}
          >
            <option value="">Choose a concert</option>
            {concerts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
        <button type="button" disabled={!wholeConcert} onClick={() => void downloadConcert()}>
          Add whole concert to Outlook
        </button>
      </div>
    </>
  );
}
