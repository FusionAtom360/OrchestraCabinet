import { collection, getDocs, limit, orderBy, query, type Firestore } from 'firebase/firestore';
import { partSchema, pieceSchema, type Part, type Piece } from '../core';
import { getDb } from './firebase';
import { writeWithHistory } from './history';

/** The library holds a few hundred pieces at most; these bound the reads. */
export const PIECE_LIMIT = 500;
export const PART_LIMIT = 200;

export type PieceRow = Piece & { id: string };
export type PartRow = Part & { id: string };

export async function listPiecesFrom(db: Firestore): Promise<PieceRow[]> {
  const snapshot = await getDocs(
    query(collection(db, 'pieces'), orderBy('title'), limit(PIECE_LIMIT)),
  );
  return snapshot.docs.flatMap((d) => {
    const parsed = pieceSchema.safeParse(d.data());
    return parsed.success ? [{ ...parsed.data, id: d.id }] : [];
  });
}

export async function listPartsFrom(db: Firestore, pieceId: string): Promise<PartRow[]> {
  const snapshot = await getDocs(
    query(collection(db, 'pieces', pieceId, 'parts'), orderBy('name'), limit(PART_LIMIT)),
  );
  return snapshot.docs.flatMap((d) => {
    const parsed = partSchema.safeParse(d.data());
    return parsed.success ? [{ ...parsed.data, id: d.id }] : [];
  });
}

export const listPieces = () => listPiecesFrom(getDb());
export const listParts = (pieceId: string) => listPartsFrom(getDb(), pieceId);

const newId = () => crypto.randomUUID();

/** Adds a piece, or replaces the one with this id. Returns its id. */
export async function savePiece(id: string | null, piece: Piece): Promise<string> {
  const pieceId = id ?? newId();
  await writeWithHistory('pieces', pieceId, piece);
  return pieceId;
}

/** Adds or replaces one part. Each part is its own logged write. */
export async function savePart(pieceId: string, id: string | null, part: Part): Promise<string> {
  const partId = id ?? newId();
  await writeWithHistory(`pieces/${pieceId}/parts`, partId, part);
  return partId;
}
