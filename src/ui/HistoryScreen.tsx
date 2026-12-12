import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { diffRecords, formatHistoryTime, formatValue, recordLabel } from '../core';
import {
  HISTORY_PAGE_SIZE,
  listHistory,
  revertEntry,
  type HistoryCursor,
  type HistoryFilter,
  type HistoryRow,
} from '../data';

const COLLECTIONS = [
  ['people', 'People'],
  ['pieces', 'Pieces'],
  ['concerts', 'Concerts'],
  ['events', 'Events'],
  ['signupSheets', 'Sign-up sheets'],
  ['stagePlans', 'Stage plans'],
  ['templates', 'Templates'],
] as const;

function action(entry: HistoryRow): string {
  if (entry.previous === null) return 'Added';
  if (entry.next === null) return 'Deleted';
  return 'Changed';
}

function Change({ entry }: { entry: HistoryRow }) {
  const changes = diffRecords(entry.previous, entry.next);
  if (changes.length === 0) return <p className="muted">No visible field changed.</p>;
  return (
    <table className="history-diff">
      <caption className="visually-hidden">Fields that changed</caption>
      <thead>
        <tr>
          <th scope="col">Field</th>
          <th scope="col">Before</th>
          <th scope="col">After</th>
        </tr>
      </thead>
      <tbody>
        {changes.map((change) => (
          <tr key={change.field}>
            <th scope="row">{change.field}</th>
            <td>
              <del>{formatValue(change.before)}</del>
            </td>
            <td>
              <ins>{formatValue(change.after)}</ins>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function HistoryScreen() {
  const [entries, setEntries] = useState<HistoryRow[]>([]);
  const [next, setNext] = useState<HistoryCursor | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [notice, setNotice] = useState('');
  const [revertError, setRevertError] = useState('');
  const [collection, setCollection] = useState('');
  const [editor, setEditor] = useState('');
  const [applied, setApplied] = useState<HistoryFilter>({});
  const request = useRef(0);

  const load = useCallback(async (filter: HistoryFilter, after: HistoryCursor | null) => {
    const mine = ++request.current;
    setLoading(true);
    setLoadError(false);
    try {
      const result = await listHistory(filter, after);
      if (mine !== request.current) return;
      setEntries((old) => (after ? [...old, ...result.entries] : result.entries));
      setNext(result.next);
    } catch {
      if (mine === request.current) setLoadError(true);
    } finally {
      if (mine === request.current) setLoading(false);
    }
  }, []);

  // The first page. The screen starts in the loading state, so nothing is set before the read.
  useEffect(() => {
    const mine = ++request.current;
    listHistory({}, null)
      .then((result) => {
        if (mine !== request.current) return;
        setEntries(result.entries);
        setNext(result.next);
        setLoading(false);
      })
      .catch(() => {
        if (mine !== request.current) return;
        setLoadError(true);
        setLoading(false);
      });
  }, []);

  function apply(event: FormEvent) {
    event.preventDefault();
    const filter: HistoryFilter = {};
    if (collection) filter.collection = collection;
    if (editor.trim()) filter.editorEmail = editor.trim();
    setApplied(filter);
    setNotice('');
    setRevertError('');
    void load(filter, null);
  }

  async function revert(entry: HistoryRow) {
    setNotice('');
    setRevertError('');
    try {
      await revertEntry(entry);
    } catch {
      setRevertError(
        'Could not revert that change. The record may have changed or been removed since.',
      );
      return;
    }
    setNotice('Reverted. The revert is now the newest entry below.');
    await load(applied, null);
  }

  return (
    <>
      <h1>History</h1>
      <p>Who changed what, and when. Revert undoes one change and is itself recorded here.</p>
      <form className="history-filters" onSubmit={apply}>
        <div>
          <label htmlFor="history-collection">Collection</label>
          <select
            id="history-collection"
            value={collection}
            onChange={(e) => setCollection(e.target.value)}
          >
            <option value="">All collections</option>
            {COLLECTIONS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="history-editor">Editor email</label>
          <input
            id="history-editor"
            type="email"
            value={editor}
            onChange={(e) => setEditor(e.target.value)}
          />
        </div>
        <button type="submit">Apply filters</button>
      </form>
      {notice && <p role="status">{notice}</p>}
      {revertError && <p role="alert">{revertError}</p>}
      {loadError && (
        <p role="alert">Could not load the history. Check your connection and try again.</p>
      )}
      {loading && <p className="muted">Loading…</p>}
      {!loading && !loadError && entries.length === 0 && <p>No changes yet.</p>}
      <ol className="history-list">
        {entries.map((entry) => {
          const label = recordLabel(entry.previous, entry.next, entry.recordId);
          return (
            <li key={entry.id} className="history-entry">
              <p>
                {action(entry)} <strong>{label}</strong>{' '}
                <span className="muted">({entry.collection})</span>
              </p>
              <p>
                <span>{entry.editorEmail}</span> ·{' '}
                <time dateTime={entry.at.toISOString()}>{formatHistoryTime(entry.at)}</time>
              </p>
              <Change entry={entry} />
              <button
                type="button"
                aria-label={`Revert change to ${label}`}
                onClick={() => void revert(entry)}
              >
                Revert
              </button>
            </li>
          );
        })}
      </ol>
      {next && (
        <button type="button" disabled={loading} onClick={() => void load(applied, next)}>
          Show {HISTORY_PAGE_SIZE} more
        </button>
      )}
    </>
  );
}
