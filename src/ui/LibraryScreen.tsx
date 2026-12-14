import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  EMPTY_PIECE_FORM,
  durationText,
  filterPiecesByComposer,
  formFromPiece,
  isActive,
  parsePartRows,
  partsMissingLink,
  pieceFromForm,
  type BlockedMessage,
  type Part,
  type Piece,
  type PieceForm,
} from '../core';
import {
  deletePart,
  deletePiece,
  listParts,
  listPieces,
  savePart,
  savePiece,
  type PartRow,
  type PieceRow,
} from '../data';
import { BlockedNotice } from './BlockedNotice';

const FIELDS: readonly [keyof PieceForm, string][] = [
  ['title', 'Title'],
  ['composer', 'Composer'],
  ['composerBirthYear', 'Composer born (year)'],
  ['composerDeathYear', 'Composer died (year)'],
  ['arranger', 'Arranger'],
  ['yearComposed', 'Year composed'],
  ['duration', 'Duration (minutes:seconds)'],
  ['instrumentation', 'Instrumentation'],
];

const SAVE_FAILED = 'That did not save. Check your connection and try again.';

function plainPiece(row: PieceRow): Piece {
  const piece: Piece & { id?: string } = { ...row };
  delete piece.id;
  return piece;
}

function PieceFormView({
  initial,
  title,
  onSubmit,
  onCancel,
}: {
  initial: PieceForm;
  title: string;
  onSubmit: (form: PieceForm) => Promise<string[]>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<string[]>([]);
  async function submit(event: FormEvent) {
    event.preventDefault();
    setErrors(await onSubmit(form));
  }
  return (
    <form className="history-filters" onSubmit={(e) => void submit(e)} noValidate>
      <h2 style={{ width: '100%' }}>{title}</h2>
      {FIELDS.map(([key, label]) => (
        <div key={key}>
          <label htmlFor={`piece-${key}`}>{label}</label>
          <input
            id={`piece-${key}`}
            value={form[key]}
            onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          />
        </div>
      ))}
      <button type="submit">Save piece</button>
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

function PartLink({ part, onSave }: { part: PartRow; onSave: (link: string) => Promise<string> }) {
  const [link, setLink] = useState(part.oneDriveLink ?? '');
  const [problem, setProblem] = useState('');
  return (
    <>
      <input
        aria-label={`OneDrive link for ${part.name}`}
        value={link}
        onChange={(e) => setLink(e.target.value)}
      />{' '}
      <button
        type="button"
        aria-label={`Save link for ${part.name}`}
        onClick={() => void onSave(link).then(setProblem)}
      >
        Save link
      </button>
      {problem && <p role="alert">{problem}</p>}
    </>
  );
}

export function LibraryScreen() {
  const [pieces, setPieces] = useState<PieceRow[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [composer, setComposer] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [parts, setParts] = useState<PartRow[] | null>(null);
  const [editing, setEditing] = useState<'new' | 'edit' | null>(null);
  const [paste, setPaste] = useState('');
  const [pasteErrors, setPasteErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);
  const [blocked, setBlocked] = useState<BlockedMessage | null>(null);

  const reloadPieces = useCallback(async () => {
    try {
      setPieces(await listPieces());
      setLoadError(false);
    } catch {
      setLoadError(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the library once on open
    void reloadPieces();
  }, [reloadPieces]);

  const selected = pieces?.find((p) => p.id === selectedId) ?? null;

  useEffect(() => {
    if (!selectedId) return;
    let current = true;
    listParts(selectedId)
      .then((rows) => current && setParts(rows))
      .catch(() => current && setProblem('Could not load the parts. Try again.'));
    return () => {
      current = false;
    };
  }, [selectedId]);

  function choose(id: string) {
    setParts(null);
    setSelectedId(id);
    setEditing(null);
    setPaste('');
    setPasteErrors([]);
    setNotice('');
    setProblem('');
    setBlocked(null);
  }

  async function submitPiece(form: PieceForm): Promise<string[]> {
    const result = pieceFromForm(
      form,
      editing === 'edit' && selected ? selected.availableParts : [],
    );
    if (!result.ok) return result.errors;
    try {
      const keepFlag = editing === 'edit' && selected?.active === false ? { active: false } : {};
      const id = await savePiece(editing === 'edit' ? selectedId : null, {
        ...result.data,
        ...keepFlag,
      });
      setNotice(`Saved ${result.data.title}.`);
      setEditing(null);
      await reloadPieces();
      if (editing === 'new') choose(id);
      return [];
    } catch {
      return [SAVE_FAILED];
    }
  }

  // Keeps the piece's list of part names in step with its parts.
  async function syncAvailable(piece: PieceRow, names: string[]) {
    await savePiece(piece.id, { ...plainPiece(piece), availableParts: names });
    await reloadPieces();
  }

  async function setPieceActive(piece: PieceRow, active: boolean) {
    setNotice('');
    setProblem('');
    setBlocked(null);
    try {
      await savePiece(piece.id, { ...plainPiece(piece), active });
      await reloadPieces();
      setNotice(`${piece.title} is now ${active ? 'active' : 'inactive'}.`);
    } catch {
      setProblem(SAVE_FAILED);
    }
  }

  async function removePiece(piece: PieceRow) {
    setNotice('');
    setProblem('');
    setBlocked(null);
    try {
      const result = await deletePiece(piece.id, piece.title);
      if (!result.ok) {
        setBlocked(result.blocked);
        return;
      }
      setSelectedId(null);
      setParts(null);
      await reloadPieces();
      setNotice(`Deleted ${piece.title}.`);
    } catch {
      setProblem(SAVE_FAILED);
    }
  }

  async function setPartActive(part: PartRow, active: boolean) {
    if (!selected) return;
    setNotice('');
    setProblem('');
    setBlocked(null);
    const { id, ...data } = part;
    try {
      await savePart(selected.id, id, { ...data, active });
      setParts(await listParts(selected.id));
      setNotice(`${part.name} is now ${active ? 'active' : 'inactive'}.`);
    } catch {
      setProblem(SAVE_FAILED);
    }
  }

  async function removePart(part: PartRow) {
    if (!selected) return;
    setNotice('');
    setProblem('');
    setBlocked(null);
    try {
      const result = await deletePart(selected.id, part.id, part.name);
      if (!result.ok) {
        setBlocked(result.blocked);
        return;
      }
      const rows = await listParts(selected.id);
      setParts(rows);
      await syncAvailable(
        selected,
        rows.map((p) => p.name),
      );
      setNotice(`Deleted ${part.name}.`);
    } catch {
      setProblem(SAVE_FAILED);
    }
  }

  async function addParts(event: FormEvent) {
    event.preventDefault();
    if (!selected || !parts) return;
    setNotice('');
    setProblem('');
    const result = parsePartRows(
      paste,
      parts.map((p) => p.name),
    );
    if (result.errors.length > 0) {
      setPasteErrors(result.errors.map((e) => `Row ${e.line}: ${e.message}`));
      return;
    }
    if (result.parts.length === 0) {
      setPasteErrors(['Paste at least one row.']);
      return;
    }
    setPasteErrors([]);
    setSaving(true);
    try {
      for (const part of result.parts) await savePart(selected.id, null, part);
      const rows = await listParts(selected.id);
      setParts(rows);
      await syncAvailable(
        selected,
        rows.map((p) => p.name),
      );
      setPaste('');
      setNotice(`Added ${result.parts.length} part${result.parts.length === 1 ? '' : 's'}.`);
    } catch {
      setProblem(SAVE_FAILED);
    } finally {
      setSaving(false);
    }
  }

  async function saveLink(part: PartRow, link: string): Promise<string> {
    if (!selected) return '';
    const value = link.trim();
    const withoutLink: Part & { id?: string } = { ...part };
    delete withoutLink.id;
    delete withoutLink.oneDriveLink;
    if (value !== '' && !/^https:\/\/\S+$/i.test(value)) {
      return 'The link must start with https://.';
    }
    try {
      await savePart(
        selected.id,
        part.id,
        value === '' ? withoutLink : { ...withoutLink, oneDriveLink: value },
      );
      setParts(await listParts(selected.id));
      setNotice(`Saved the link for ${part.name}.`);
      return '';
    } catch {
      return SAVE_FAILED;
    }
  }

  const shown = filterPiecesByComposer(pieces ?? [], composer);
  const missing = parts ? partsMissingLink(parts).length : 0;

  return (
    <>
      <h1>Library</h1>
      <p>Pieces and their parts. Each part shows whether it has a OneDrive link.</p>
      {notice && <p role="status">{notice}</p>}
      {problem && <p role="alert">{problem}</p>}
      {blocked && <BlockedNotice blocked={blocked} />}
      {loadError && (
        <p role="alert">Could not load the library. Check your connection and try again.</p>
      )}
      <div className="history-filters">
        <div>
          <label htmlFor="library-composer">Filter by composer</label>
          <input
            id="library-composer"
            value={composer}
            onChange={(e) => setComposer(e.target.value)}
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing('new');
            setNotice('');
          }}
        >
          Add piece
        </button>
      </div>
      {editing === 'new' && (
        <PieceFormView
          initial={EMPTY_PIECE_FORM}
          title="New piece"
          onSubmit={submitPiece}
          onCancel={() => setEditing(null)}
        />
      )}
      {pieces === null && !loadError && <p className="muted">Loading…</p>}
      {pieces && (
        <table className="history-diff">
          <caption className="visually-hidden">Pieces in the library</caption>
          <thead>
            <tr>
              <th scope="col">Title</th>
              <th scope="col">Composer</th>
              <th scope="col">Duration</th>
              <th scope="col">Parts</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr key={p.id}>
                <th scope="row">
                  <button
                    type="button"
                    aria-pressed={p.id === selectedId}
                    onClick={() => choose(p.id)}
                  >
                    {p.title}
                    {isActive(p) ? '' : ' (inactive)'}
                  </button>
                </th>
                <td>{p.composer}</td>
                <td>{durationText(p.durationSeconds)}</td>
                <td>{p.availableParts.length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {pieces && shown.length === 0 && <p className="muted">No pieces match.</p>}
      {selected && (
        <section aria-labelledby="piece-heading">
          <h2 id="piece-heading">{selected.title}</h2>
          <p>
            {selected.composer}
            {selected.arranger ? `, arranged by ${selected.arranger}` : ''}
            {selected.yearComposed ? ` (${selected.yearComposed})` : ''}
            {selected.instrumentation ? ` · ${selected.instrumentation}` : ''}
          </p>
          <button type="button" onClick={() => setEditing('edit')}>
            Edit piece
          </button>{' '}
          <button type="button" onClick={() => void setPieceActive(selected, !isActive(selected))}>
            {isActive(selected) ? 'Mark piece inactive' : 'Mark piece active'}
          </button>{' '}
          <button type="button" onClick={() => void removePiece(selected)}>
            Delete piece
          </button>
          {editing === 'edit' && (
            <PieceFormView
              initial={formFromPiece(selected)}
              title={`Edit ${selected.title}`}
              onSubmit={submitPiece}
              onCancel={() => setEditing(null)}
            />
          )}
          <h3>Parts</h3>
          {parts === null && <p className="muted">Loading…</p>}
          {parts && missing > 0 && (
            <p role="status">
              {missing} part{missing === 1 ? ' has' : 's have'} no link yet.
            </p>
          )}
          {parts && (
            <table className="history-diff">
              <caption className="visually-hidden">Parts of {selected.title}</caption>
              <thead>
                <tr>
                  <th scope="col">Part</th>
                  <th scope="col">Number</th>
                  <th scope="col">Pages</th>
                  <th scope="col">Digital copy</th>
                  <th scope="col">OneDrive link</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {parts.map((part) => (
                  <tr key={part.id}>
                    <th scope="row">
                      {part.name}
                      {isActive(part) ? '' : ' (inactive)'}
                    </th>
                    <td>{part.number ?? ''}</td>
                    <td>{part.pageCount ?? ''}</td>
                    <td>{part.oneDriveLink ? 'Has link' : 'No link'}</td>
                    <td>
                      <PartLink
                        key={part.oneDriveLink ?? ''}
                        part={part}
                        onSave={(link) => saveLink(part, link)}
                      />
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => void setPartActive(part, !isActive(part))}
                      >
                        {isActive(part) ? 'Mark inactive' : 'Mark active'}
                        <span className="visually-hidden"> {part.name}</span>
                      </button>{' '}
                      <button type="button" onClick={() => void removePart(part)}>
                        Delete<span className="visually-hidden"> {part.name}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <form onSubmit={(e) => void addParts(e)} noValidate>
            <label htmlFor="library-paste">Paste parts (one per row: name, link, pages)</label>
            <p className="muted">
              Copy rows from a spreadsheet. The link and pages are optional. Columns are separated
              by a tab.
            </p>
            <textarea
              id="library-paste"
              rows={8}
              style={{ width: '100%', maxWidth: '40rem' }}
              value={paste}
              onChange={(e) => setPaste(e.target.value)}
            />
            <div>
              <button type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Add pasted parts'}
              </button>
            </div>
            {pasteErrors.length > 0 && (
              <ul role="alert">
                {pasteErrors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
          </form>
        </section>
      )}
    </>
  );
}
