/** One place a record is used: a concert and a plain description of how. */
export interface Usage {
  concertId: string;
  concertTitle: string;
  detail: string;
}

export type DeletableKind = 'person' | 'piece' | 'part';

/** The concerts whose program holds the piece. */
export function pieceUsages(
  concerts: readonly { id: string; title: string; programOrder: readonly string[] }[],
  pieceId: string,
): Usage[] {
  return concerts
    .filter((c) => c.programOrder.includes(pieceId))
    .map((c) => ({ concertId: c.id, concertTitle: c.title, detail: 'in the program' }));
}

export interface BlockedMessage {
  title: string;
  lines: string[];
  hint: string;
}

export function blockedMessage(
  _kind: DeletableKind,
  name: string,
  usages: readonly Usage[],
): BlockedMessage {
  const concerts = new Set(usages.map((u) => u.concertId)).size;
  return {
    title: `${name} is used by ${concerts} concert${concerts === 1 ? '' : 's'}, so it cannot be deleted.`,
    lines: usages.map((u) => `${u.concertTitle}: ${u.detail}`),
    hint: 'Mark it inactive instead. It drops out of pickers and keeps its history.',
  };
}

/** A record with no active flag counts as active. */
export const isActive = (r: { active?: boolean }): boolean => r.active !== false;

/** Records a picker should offer: the active ones, plus the one already chosen. */
export function pickable<T extends { id: string; active?: boolean }>(
  rows: readonly T[],
  chosenId = '',
): T[] {
  return rows.filter((r) => isActive(r) || r.id === chosenId);
}
