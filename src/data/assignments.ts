import { collection, getDocs, limit, query, type Firestore } from 'firebase/firestore';
import { assignmentSchema, type Assignment, type AssignmentRow } from '../core';
import { getDb } from './firebase';
import { writeWithHistory } from './history';

/** About 120 chairs times a dozen pieces; this bounds the read of one concert's assignments. */
export const ASSIGNMENT_LIMIT = 3000;

const path = (concertId: string) => `concerts/${concertId}/assignments`;

/** One concert's assignments. One read; no live listener. */
export async function listAssignmentsFrom(
  db: Firestore,
  concertId: string,
): Promise<AssignmentRow[]> {
  const snapshot = await getDocs(
    query(collection(db, 'concerts', concertId, 'assignments'), limit(ASSIGNMENT_LIMIT)),
  );
  return snapshot.docs.flatMap((d) => {
    const parsed = assignmentSchema.safeParse(d.data());
    return parsed.success ? [{ ...parsed.data, id: d.id }] : [];
  });
}

export const listAssignments = (concertId: string) => listAssignmentsFrom(getDb(), concertId);

/** Adds or replaces one assignment through writeWithHistory. */
export async function saveAssignment(
  concertId: string,
  id: string,
  assignment: Assignment,
): Promise<void> {
  await writeWithHistory(path(concertId), id, { ...assignment });
}

/** Clears a cell: deletes the assignment, logged so it can be reverted. */
export async function removeAssignment(concertId: string, id: string): Promise<void> {
  await writeWithHistory(path(concertId), id, null);
}
