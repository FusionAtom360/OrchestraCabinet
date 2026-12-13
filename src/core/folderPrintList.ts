import type { Chair, Concert, Person, Assignment } from './schemas';
import { seatKind, sortChairs, type SeatKind } from './seating';

export interface PrintListPart {
  id: string;
  name: string;
  oneDriveLink?: string | undefined;
  pageCount?: number | undefined;
}
export interface PrintListPiece {
  id: string;
  title: string;
  parts: readonly PrintListPart[];
}
export interface PrintListInput {
  concert: Pick<Concert, 'programOrder'>;
  chairs: readonly (Chair & { id: string })[];
  people: readonly (Pick<Person, 'status'> & { id: string })[];
  pieces: readonly PrintListPiece[];
  assignments: readonly (Assignment & { id: string })[];
}

export interface FolderEntry {
  pieceId: string;
  pieceTitle: string;
  partId: string;
  partName: string;
  copies: number;
}
export interface Folder {
  chairId: string;
  label: string;
  section: string;
  kind: SeatKind;
  entries: FolderEntry[];
}
/** Copies of one part. A chair with nobody seated is counted apart, never as a student or professional. */
export interface PartTotal {
  pieceId: string;
  pieceTitle: string;
  partId: string;
  partName: string;
  student: number;
  professional: number;
  unassigned: number;
  total: number;
}
export type PrintWarning =
  | { type: 'unassigned-chair'; chairId: string; message: string }
  | { type: 'part-without-link'; pieceId: string; partId: string; message: string }
  | { type: 'part-without-page-count'; pieceId: string; partId: string; message: string };

export interface PrintList {
  folders: Folder[];
  totals: PartTotal[];
  warnings: PrintWarning[];
}

const byName = (a: string, b: string) => a.localeCompare(b, 'en') || (a < b ? -1 : a > b ? 1 : 0);

/**
 * The librarian's folder print list: for each chair's folder, in program order, the part of each
 * piece and its copy count; totals per part by batch; and warnings. The result does not depend on
 * the order the inputs arrive in.
 */
export function folderPrintList(input: PrintListInput): PrintList {
  const peopleById = new Map(input.people.map((p) => [p.id, p]));
  const piecesById = new Map(input.pieces.map((p) => [p.id, p]));
  const program = [...new Set(input.concert.programOrder)].filter((id) => piecesById.has(id));
  const position = new Map(program.map((id, i) => [id, i]));

  const used = new Map<string, { piece: PrintListPiece; part: PrintListPart }>(); // key piece|part
  const entriesByChair = new Map<string, FolderEntry[]>();
  const totals = new Map<string, PartTotal>();
  const kindOf = (c: Chair) => seatKind(c.personId ? peopleById.get(c.personId) : undefined);
  const chairsById = new Map(input.chairs.map((c) => [c.id, c]));

  // Deterministic order regardless of arrival order.
  const assignments = [...input.assignments].sort((a, b) => byName(a.id, b.id));
  for (const a of assignments) {
    const piece = piecesById.get(a.pieceId);
    const chair = chairsById.get(a.chairId);
    const part = piece?.parts.find((p) => p.id === a.partId);
    if (!piece || !chair || !part || !position.has(a.pieceId)) continue;
    const key = `${piece.id}|${part.id}`;
    used.set(key, { piece, part });
    const list = entriesByChair.get(chair.id) ?? [];
    list.push({
      pieceId: piece.id,
      pieceTitle: piece.title,
      partId: part.id,
      partName: part.name,
      copies: a.copies,
    });
    entriesByChair.set(chair.id, list);
    const total = totals.get(key) ?? {
      pieceId: piece.id,
      pieceTitle: piece.title,
      partId: part.id,
      partName: part.name,
      student: 0,
      professional: 0,
      unassigned: 0,
      total: 0,
    };
    const kind = kindOf(chair);
    if (kind === 'student') total.student += a.copies;
    else if (kind === 'professional') total.professional += a.copies;
    else total.unassigned += a.copies;
    total.total += a.copies;
    totals.set(key, total);
  }

  const folders: Folder[] = sortChairs(input.chairs).map((c) => ({
    chairId: c.id,
    label: c.label,
    section: c.section,
    kind: kindOf(c),
    entries: (entriesByChair.get(c.id) ?? []).sort(
      (a, b) =>
        position.get(a.pieceId)! - position.get(b.pieceId)! ||
        byName(a.partName, b.partName) ||
        byName(a.partId, b.partId),
    ),
  }));

  const orderedTotals = [...totals.values()].sort(
    (a, b) =>
      position.get(a.pieceId)! - position.get(b.pieceId)! ||
      byName(a.partName, b.partName) ||
      byName(a.partId, b.partId),
  );

  const warnings: PrintWarning[] = [];
  for (const f of folders) {
    if (f.kind === 'empty') {
      warnings.push({
        type: 'unassigned-chair',
        chairId: f.chairId,
        message: `${f.label} has no person assigned.`,
      });
    }
  }
  for (const t of orderedTotals) {
    const { piece, part } = used.get(`${t.pieceId}|${t.partId}`)!;
    const label = `${piece.title}: ${part.name}`;
    if (!part.oneDriveLink) {
      warnings.push({
        type: 'part-without-link',
        pieceId: piece.id,
        partId: part.id,
        message: `${label} has no OneDrive link.`,
      });
    }
    if (part.pageCount === undefined) {
      warnings.push({
        type: 'part-without-page-count',
        pieceId: piece.id,
        partId: part.id,
        message: `${label} has no page count.`,
      });
    }
  }
  return { folders, totals: orderedTotals, warnings };
}
