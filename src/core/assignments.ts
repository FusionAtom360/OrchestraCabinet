import type { Assignment } from './schemas';
import { sortChairs, type ChairRow } from './seating';

export type AssignmentRow = Assignment & { id: string };
export interface PartOption {
  id: string;
  name: string;
  active?: boolean;
}
export interface PiecePartOptions {
  id: string;
  parts: readonly PartOption[];
}

const WIND_BRASS = [
  'Piccolo',
  'Flute',
  'Oboe',
  'English Horn',
  'Clarinet',
  'Bass Clarinet',
  'Bassoon',
  'Contrabassoon',
  'Horn',
  'Trumpet',
  'Trombone',
  'Bass Trombone',
  'Tuba',
];

/** Wind and brass chairs set a copy count per cell; every other chair gets one copy. */
export const isWindBrass = (section: string) => WIND_BRASS.includes(section);

/** One cell per chair and piece: the id is built from both, so a cell never holds two records. */
export const assignmentId = (chairId: string, pieceId: string) => `${chairId}-${pieceId}`;

export const findAssignment = (
  assignments: readonly AssignmentRow[],
  chairId: string,
  pieceId: string,
) => assignments.find((a) => a.chairId === chairId && a.pieceId === pieceId);

/** Labels of the other chairs given this same part of this piece (empty when none). */
export function sharedWith(
  assignments: readonly AssignmentRow[],
  chairs: readonly ChairRow[],
  chairId: string,
  pieceId: string,
  partId: string,
): string[] {
  if (partId === '') return [];
  const others = new Set(
    assignments
      .filter((a) => a.pieceId === pieceId && a.partId === partId && a.chairId !== chairId)
      .map((a) => a.chairId),
  );
  return sortChairs(chairs.filter((c) => others.has(c.id))).map((c) => c.label);
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The part named like the chair ("Horn 3"), else like its section ("Violin I"). */
export function matchPart<P extends PartOption>(
  parts: readonly P[],
  chair: Pick<ChairRow, 'label' | 'section'>,
): P | undefined {
  return (
    parts.find((p) => same(p.name, chair.label)) ?? parts.find((p) => same(p.name, chair.section))
  );
}

export interface CellPlan {
  chairId: string;
  partId: string;
  copies: number;
}

/** Copies one cell to the empty cells of the chairs below it in the same section. */
export function planFillDown(
  chairs: readonly ChairRow[],
  assignments: readonly AssignmentRow[],
  fromChairId: string,
  pieceId: string,
): CellPlan[] {
  const source = findAssignment(assignments, fromChairId, pieceId);
  const from = chairs.find((c) => c.id === fromChairId);
  if (!source || !from) return [];
  const sorted = sortChairs(chairs.filter((c) => c.section === from.section));
  return sorted
    .slice(sorted.findIndex((c) => c.id === fromChairId) + 1)
    .filter((c) => !findAssignment(assignments, c.id, pieceId))
    .map((c) => ({ chairId: c.id, partId: source.partId, copies: source.copies }));
}

/** For one chair, the part named after it in each piece where its cell is still empty. */
export function planSameAsChair(
  chair: ChairRow,
  pieces: readonly PiecePartOptions[],
  assignments: readonly AssignmentRow[],
): { pieceId: string; partId: string; copies: number }[] {
  return pieces.flatMap((piece) => {
    if (findAssignment(assignments, chair.id, piece.id)) return [];
    const part = matchPart(piece.parts, chair);
    return part ? [{ pieceId: piece.id, partId: part.id, copies: 1 }] : [];
  });
}

export type CopiesResult = { ok: true; value: number } | { ok: false; message: string };

export function parseCopies(text: string): CopiesResult {
  const t = text.trim();
  if (!/^\d+$/.test(t) || Number(t) < 1) {
    return { ok: false, message: 'Copies must be a whole number, 1 or more.' };
  }
  return { ok: true, value: Number(t) };
}
