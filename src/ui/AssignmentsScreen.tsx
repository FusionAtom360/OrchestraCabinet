import { useCallback, useEffect, useState } from 'react';
import {
  assignmentId,
  findAssignment,
  isWindBrass,
  parseCopies,
  pickable,
  planFillDown,
  planSameAsChair,
  sharedWith,
  sortChairs,
  type AssignmentRow,
  type ChairRow,
  type ConcertItem,
  type PartOption,
} from '../core';
import {
  listAssignments,
  listChairs,
  listConcerts,
  listParts,
  listPieces,
  removeAssignment,
  saveAssignment,
  type PieceRow,
} from '../data';

const SAVE_FAILED = 'That did not save. Check your connection and try again.';

interface PieceColumn {
  piece: PieceRow;
  parts: PartOption[];
}

export function AssignmentsScreen() {
  const [concerts, setConcerts] = useState<ConcertItem[] | null>(null);
  const [pieces, setPieces] = useState<PieceRow[]>([]);
  const [concertId, setConcertId] = useState('');
  const [chairs, setChairs] = useState<ChairRow[] | null>(null);
  const [columns, setColumns] = useState<PieceColumn[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [loadError, setLoadError] = useState(false);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let live = true;
    Promise.all([listConcerts(), listPieces()])
      .then(([c, p]) => {
        if (!live) return;
        setConcerts(c);
        setPieces(p);
      })
      .catch(() => live && setLoadError(true));
    return () => {
      live = false;
    };
  }, []);

  const load = useCallback(
    (id: string) => {
      setChairs(null);
      if (id === '') return;
      const concert = concerts?.find((c) => c.id === id);
      const shown = (concert?.programOrder ?? []).flatMap((pid) => {
        const piece = pieces.find((p) => p.id === pid);
        return piece ? [piece] : [];
      });
      Promise.all([
        listChairs(id),
        listAssignments(id),
        Promise.all(shown.map((piece) => listParts(piece.id))),
      ])
        .then(([c, a, parts]) => {
          setColumns(
            shown.map((piece, i) => ({
              piece,
              parts: (parts[i] ?? []).map((p) => ({ id: p.id, name: p.name, active: p.active })),
            })),
          );
          setAssignments(a);
          setChairs(sortChairs(c));
        })
        .catch(() => setLoadError(true));
    },
    [concerts, pieces],
  );

  function choose(id: string) {
    setConcertId(id);
    setProblem('');
    setNotice('');
    load(id);
  }

  /** Writes one cell (partId '' clears it) and keeps the local grid in step. */
  async function put(chairId: string, pieceId: string, partId: string, copies: number) {
    const existing = findAssignment(assignments, chairId, pieceId);
    if (partId === '') {
      if (!existing) return;
      await removeAssignment(concertId, existing.id);
      setAssignments((all) => all.filter((a) => a.id !== existing.id));
      return;
    }
    const row: AssignmentRow = {
      id: existing?.id ?? assignmentId(chairId, pieceId),
      concertId,
      pieceId,
      partId,
      chairId,
      copies,
    };
    const { id, ...data } = row;
    await saveAssignment(concertId, id, data);
    setAssignments((all) => [...all.filter((a) => a.id !== id), row]);
  }

  async function run(job: () => Promise<string>) {
    setProblem('');
    setNotice('');
    try {
      setNotice(await job());
    } catch {
      setProblem(SAVE_FAILED);
    }
  }

  const choosePart = (chair: ChairRow, pieceId: string, partId: string) =>
    run(async () => {
      const copies = findAssignment(assignments, chair.id, pieceId)?.copies ?? 1;
      await put(chair.id, pieceId, partId, copies);
      return partId === '' ? `Cleared ${chair.label}.` : `Saved ${chair.label}.`;
    });

  function setCopies(chair: ChairRow, pieceId: string, text: string) {
    const current = findAssignment(assignments, chair.id, pieceId);
    if (!current) return Promise.resolve();
    const parsed = parseCopies(text);
    if (!parsed.ok) {
      setNotice('');
      setProblem(parsed.message);
      return Promise.resolve();
    }
    if (parsed.value === current.copies) return Promise.resolve();
    return run(async () => {
      await put(chair.id, pieceId, current.partId, parsed.value);
      return `${chair.label} now gets ${parsed.value} ${parsed.value === 1 ? 'copy' : 'copies'}.`;
    });
  }

  const fillDown = (chair: ChairRow, pieceId: string) =>
    run(async () => {
      const plan = planFillDown(chairs ?? [], assignments, chair.id, pieceId);
      if (plan.length === 0) return `Nothing to fill below ${chair.label}.`;
      await Promise.all(plan.map((p) => put(p.chairId, pieceId, p.partId, p.copies)));
      return `Filled ${plan.length} chairs below ${chair.label}.`;
    });

  const sameAsChair = (chair: ChairRow) =>
    run(async () => {
      const plan = planSameAsChair(
        chair,
        columns.map((c) => ({ id: c.piece.id, parts: c.parts })),
        assignments,
      );
      if (plan.length === 0) return `No empty cell for ${chair.label} has a part with its name.`;
      await Promise.all(plan.map((p) => put(chair.id, p.pieceId, p.partId, p.copies)));
      return `Filled ${plan.length} cells for ${chair.label}.`;
    });

  const sorted = chairs ?? [];

  return (
    <>
      <h1>Part assignments</h1>
      <p>The part each chair plays in each piece. Changes save straight away.</p>
      {notice && <p role="status">{notice}</p>}
      {problem && <p role="alert">{problem}</p>}
      {loadError && (
        <p role="alert">Could not load the assignments. Check your connection and try again.</p>
      )}
      <div className="history-filters">
        <div>
          <label htmlFor="assign-concert">Concert</label>
          <select id="assign-concert" value={concertId} onChange={(e) => choose(e.target.value)}>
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
      {chairs && chairs.length === 0 && (
        <p className="muted">
          This concert has no chairs yet. Add them on the <a href="#/seating">Seating</a> screen.
        </p>
      )}
      {chairs && chairs.length > 0 && columns.length === 0 && (
        <p className="muted">
          This concert has no pieces in its program yet. Add them on the{' '}
          <a href="#/concerts">Concerts</a> screen.
        </p>
      )}
      {chairs && chairs.length > 0 && columns.length > 0 && (
        <div className="assign-scroll" role="region" aria-label="Part assignments" tabIndex={0}>
          <table className="history-diff assign-grid">
            <thead>
              <tr>
                <th scope="col">Chair</th>
                {columns.map(({ piece, parts }) => (
                  <th scope="col" key={piece.id}>
                    {piece.title}
                    {parts.length === 0 && (
                      <>
                        <br />
                        <span className="muted">No parts yet. </span>
                        <a href="#/library">Add parts in the Library</a>
                      </>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((chair) => (
                <tr key={chair.id}>
                  <th scope="row">
                    {chair.label}
                    <br />
                    <button
                      type="button"
                      className="assign-small"
                      aria-label={`Same as chair label for ${chair.label}`}
                      onClick={() => void sameAsChair(chair)}
                    >
                      Same as chair label
                    </button>
                  </th>
                  {columns.map(({ piece, parts }) => {
                    const cell = findAssignment(assignments, chair.id, piece.id);
                    const shared = cell
                      ? sharedWith(assignments, sorted, chair.id, piece.id, cell.partId)
                      : [];
                    return (
                      <td key={piece.id}>
                        <select
                          aria-label={`Part for ${chair.label} in ${piece.title}`}
                          value={cell?.partId ?? ''}
                          disabled={parts.length === 0}
                          onChange={(e) => void choosePart(chair, piece.id, e.target.value)}
                        >
                          <option value="">None</option>
                          {pickable(parts, cell?.partId).map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        {cell && isWindBrass(chair.section) && (
                          <>
                            {' '}
                            <input
                              key={`${cell.id}-${cell.copies}`}
                              aria-label={`Copies for ${chair.label} in ${piece.title}`}
                              inputMode="numeric"
                              size={3}
                              defaultValue={cell.copies}
                              onBlur={(e) => void setCopies(chair, piece.id, e.target.value)}
                            />
                          </>
                        )}
                        {cell && (
                          <>
                            {' '}
                            <button
                              type="button"
                              className="assign-small"
                              aria-label={`Fill down ${chair.label} in ${piece.title}`}
                              onClick={() => void fillDown(chair, piece.id)}
                            >
                              Fill down
                            </button>
                          </>
                        )}
                        {shared.length > 0 && (
                          <p className="assign-flag">{`Also given to ${shared.join(', ')}`}</p>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
