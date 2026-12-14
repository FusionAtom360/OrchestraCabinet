import { useMemo, useState } from 'react';
import {
  folderPrintList,
  formatConcertWhen,
  type AssignmentRow,
  type ChairRow,
  type ConcertItem,
  type PrintList,
  type PersonRow,
  type PrintListPiece,
} from '../core';
import {
  listAssignments,
  listChairs,
  listConcerts,
  listParts,
  listPeople,
  listPieces,
} from '../data';
import { renderFolderPrintListPdf } from '../pdf';
import { downloadPdf } from './download';
import { loadPdfAssets } from './pdfAssets';
import { useEffect } from 'react';

const KIND_TEXT = { student: 'Student', professional: 'Professional', empty: 'Nobody seated' };

interface Loaded {
  chairs: ChairRow[];
  people: PersonRow[];
  pieces: PrintListPiece[];
  assignments: AssignmentRow[];
}

export function PrintListScreen() {
  const [concerts, setConcerts] = useState<ConcertItem[] | null>(null);
  const [concertId, setConcertId] = useState('');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [view, setView] = useState<'folder' | 'part'>('folder');
  const [loadError, setLoadError] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    let live = true;
    listConcerts()
      .then((c) => live && setConcerts(c))
      .catch(() => live && setLoadError(true));
    return () => {
      live = false;
    };
  }, []);

  const concert = concerts?.find((c) => c.id === concertId);

  function choose(id: string) {
    setConcertId(id);
    setLoaded(null);
    setProblem('');
    const picked = concerts?.find((c) => c.id === id);
    if (!picked) return;
    Promise.all([listChairs(id), listAssignments(id), listPeople(), listPieces()])
      .then(async ([chairs, assignments, people, allPieces]) => {
        const shown = picked.programOrder.flatMap((pid) => allPieces.filter((p) => p.id === pid));
        const parts = await Promise.all(shown.map((p) => listParts(p.id)));
        setLoaded({
          chairs,
          people,
          assignments,
          pieces: shown.map((p, i) => ({ id: p.id, title: p.title, parts: parts[i] ?? [] })),
        });
      })
      .catch(() => setLoadError(true));
  }

  const list: PrintList | null = useMemo(
    () => (concert && loaded ? folderPrintList({ concert, ...loaded }) : null),
    [concert, loaded],
  );

  const linkOf = useMemo(() => {
    const map = new Map<string, string | undefined>();
    for (const piece of loaded?.pieces ?? [])
      for (const part of piece.parts) map.set(`${piece.id}|${part.id}`, part.oneDriveLink);
    return map;
  }, [loaded]);

  const partName = (pieceId: string, partId: string, name: string) => {
    const link = linkOf.get(`${pieceId}|${partId}`);
    return link ? (
      <a href={link} target="_blank" rel="noopener noreferrer">
        {name}
        <span className="visually-hidden"> (opens the OneDrive file in a new tab)</span>
      </a>
    ) : (
      <>
        {name} <span className="muted">(no link)</span>
      </>
    );
  };

  async function makePdf() {
    if (!concert || !list) return;
    setProblem('');
    try {
      const { files, logoSvg } = await loadPdfAssets();
      const bytes = await renderFolderPrintListPdf(
        list,
        { concertTitle: concert.title, dateText: formatConcertWhen(concert.startsAt) },
        files,
        logoSvg,
      );
      downloadPdf(`folder-print-list-${concert.title.replace(/[^A-Za-z0-9]+/g, '-')}.pdf`, bytes);
    } catch {
      setProblem('The PDF could not be made. Try again.');
    }
  }

  return (
    <>
      <h1>Folder print list</h1>
      <p>Which part of each piece goes in each folder, and how many copies to print.</p>
      {problem && <p role="alert">{problem}</p>}
      {loadError && (
        <p role="alert">Could not load the print list. Check your connection and try again.</p>
      )}
      <div className="history-filters">
        <div>
          <label htmlFor="print-concert">Concert</label>
          <select id="print-concert" value={concertId} onChange={(e) => choose(e.target.value)}>
            <option value="">Choose a concert</option>
            {(concerts ?? []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>
        {list && (
          <div>
            <label htmlFor="print-view">Show</label>
            <select
              id="print-view"
              value={view}
              onChange={(e) => setView(e.target.value as 'folder' | 'part')}
            >
              <option value="folder">By folder</option>
              <option value="part">By part</option>
            </select>
          </div>
        )}
        {list && (
          <button type="button" onClick={() => void makePdf()}>
            Download checklist PDF
          </button>
        )}
      </div>
      {concertId !== '' && !loaded && !loadError && <p className="muted">Loading…</p>}
      {list && list.warnings.length > 0 && (
        <section aria-label="Check before copying">
          <h2>Check before copying</h2>
          <ul>
            {list.warnings.map((w) => (
              <li key={`${w.type}-${w.message}`}>{w.message}</li>
            ))}
          </ul>
        </section>
      )}
      {list && list.folders.length === 0 && (
        <p className="muted">This concert has no chairs yet.</p>
      )}
      {list && view === 'folder' && list.folders.length > 0 && (
        <table className="history-diff">
          <caption className="visually-hidden">Parts in each folder</caption>
          <thead>
            <tr>
              <th scope="col">Folder</th>
              <th scope="col">Piece</th>
              <th scope="col">Part</th>
              <th scope="col">Copies</th>
            </tr>
          </thead>
          <tbody>
            {list.folders.map((f) =>
              f.entries.length === 0 ? (
                <tr key={f.chairId}>
                  <th scope="row">
                    {f.label} <span className="muted">({KIND_TEXT[f.kind]})</span>
                  </th>
                  <td colSpan={3} className="muted">
                    No parts assigned
                  </td>
                </tr>
              ) : (
                f.entries.map((e, i) => (
                  <tr key={`${f.chairId}-${e.pieceId}-${e.partId}`}>
                    {i === 0 && (
                      <th scope="row" rowSpan={f.entries.length}>
                        {f.label} <span className="muted">({KIND_TEXT[f.kind]})</span>
                      </th>
                    )}
                    <td>{e.pieceTitle}</td>
                    <td>{partName(e.pieceId, e.partId, e.partName)}</td>
                    <td>{e.copies}</td>
                  </tr>
                ))
              ),
            )}
          </tbody>
        </table>
      )}
      {list && view === 'part' && list.totals.length === 0 && (
        <p className="muted">No parts are assigned yet.</p>
      )}
      {list && view === 'part' && list.totals.length > 0 && (
        <table className="history-diff">
          <caption className="visually-hidden">Copies of each part</caption>
          <thead>
            <tr>
              <th scope="col">Piece</th>
              <th scope="col">Part</th>
              <th scope="col">Student</th>
              <th scope="col">Professional</th>
              <th scope="col">Unassigned</th>
              <th scope="col">Total</th>
              <th scope="col">Folders</th>
            </tr>
          </thead>
          <tbody>
            {list.totals.map((t) => (
              <tr key={`${t.pieceId}-${t.partId}`}>
                <td>{t.pieceTitle}</td>
                <th scope="row">{partName(t.pieceId, t.partId, t.partName)}</th>
                <td>{t.student}</td>
                <td>{t.professional}</td>
                <td>{t.unassigned}</td>
                <td>{t.total}</td>
                <td>
                  {list.folders
                    .filter((f) =>
                      f.entries.some((e) => e.pieceId === t.pieceId && e.partId === t.partId),
                    )
                    .map((f) => f.label)
                    .join(', ')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
