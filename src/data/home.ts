import type { Firestore } from 'firebase/firestore';
import {
  folderPrintList,
  homeWindow,
  openDeadlines,
  upcomingEvents,
  type CalendarItem,
  type ConcertItem,
  type DeadlineItem,
  type PinnedLink,
  type PrintWarning,
} from '../core';
import { listAssignmentsFrom } from './assignments';
import { getNextConcertFrom } from './concerts';
import { listEventsInRangeFrom } from './events';
import { getDb } from './firebase';
import { listPartsFrom, listPiecesFrom } from './library';
import { listPeopleFrom } from './people';
import { listChairsFrom } from './seating';
import { getPinnedLinksFrom } from './settings';

export interface HomeData {
  events: CalendarItem[];
  deadlines: DeadlineItem[];
  concert: ConcertItem | null;
  warnings: PrintWarning[];
  links: PinnedLink[];
  /**
   * One name per collection read, in the order they were asked for. The Home screen reads at most
   * eight collections: events, concerts, settings, then (only when a concert is coming up) chairs,
   * assignments, people, pieces and parts. The program's parts are one read per piece, counted
   * once as "parts". Each is a bounded one-time read; Home holds no live listener.
   */
  reads: string[];
}

/** Everything the Home screen shows, read once. */
export async function loadHomeFrom(db: Firestore, now: Date): Promise<HomeData> {
  const reads: string[] = [];
  const track = <T>(name: string, read: Promise<T>) => {
    reads.push(name);
    return read;
  };
  const { start, end } = homeWindow(now);
  const [events, concert, links] = await Promise.all([
    track('events', listEventsInRangeFrom(db, start, end)),
    track('concerts', getNextConcertFrom(db, now)),
    track('settings', getPinnedLinksFrom(db)),
  ]);

  let warnings: PrintWarning[] = [];
  if (concert) {
    const [chairs, assignments, people, allPieces] = await Promise.all([
      track('chairs', listChairsFrom(db, concert.id)),
      track('assignments', listAssignmentsFrom(db, concert.id)),
      track('people', listPeopleFrom(db)),
      track('pieces', listPiecesFrom(db)),
    ]);
    const shown = concert.programOrder.flatMap((id) => allPieces.filter((p) => p.id === id));
    const parts = shown.length
      ? await track('parts', Promise.all(shown.map((p) => listPartsFrom(db, p.id))))
      : [];
    warnings = folderPrintList({
      concert,
      chairs,
      people,
      assignments,
      pieces: shown.map((p, i) => ({ id: p.id, title: p.title, parts: parts[i] ?? [] })),
    }).warnings;
  }

  return {
    events: upcomingEvents(events, now),
    deadlines: openDeadlines({ events, concert, now }),
    concert,
    warnings,
    links,
    reads,
  };
}

export const loadHome = (now: Date) => loadHomeFrom(getDb(), now);
