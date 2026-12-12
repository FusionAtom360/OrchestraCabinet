import { describe, expect, it } from 'vitest';
import {
  assignmentSchema,
  chairSchema,
  concertSchema,
  eventSchema,
  partSchema,
  personSchema,
  pieceSchema,
} from '../../src/core/schemas';
import {
  buildAssignments,
  buildChairs,
  buildConcerts,
  buildEvents,
  buildParts,
  buildPeople,
  buildPieces,
} from './index';

describe('dummy fixtures match the schemas', () => {
  it('has about 60 people, all valid, with fake names and example.com emails', () => {
    const people = buildPeople();
    expect(people).toHaveLength(60);
    for (const p of people) {
      expect(personSchema.safeParse(p.data).success, p.id).toBe(true);
      expect(p.data.email).toMatch(/@example\.com$/);
    }
    expect(new Set(people.map((p) => p.data.email)).size).toBe(60);
    expect(new Set(people.map((p) => p.id)).size).toBe(60);
    expect(new Set(people.map((p) => p.data.status))).toEqual(
      new Set(['student', 'alumni', 'faculty', 'professional']),
    );
  });

  it('has 4 pieces whose parts are valid and listed in availableParts', () => {
    const pieces = buildPieces();
    expect(pieces).toHaveLength(4);
    for (const p of pieces) expect(pieceSchema.safeParse(p.data).success, p.id).toBe(true);
    const parts = buildParts();
    for (const part of parts) expect(partSchema.safeParse(part.data).success, part.id).toBe(true);
    for (const piece of pieces) {
      const names = parts.filter((x) => x.pieceId === piece.id).map((x) => x.data.name);
      expect(names.sort()).toEqual([...piece.data.availableParts].sort());
    }
    expect(parts.some((p) => p.data.oneDriveLink === undefined)).toBe(true);
  });

  it('has 2 concerts with valid chairs and assignments that point at real records', () => {
    const concerts = buildConcerts();
    expect(concerts).toHaveLength(2);
    for (const c of concerts) expect(concertSchema.safeParse(c.data).success, c.id).toBe(true);
    const pieceIds = new Set(buildPieces().map((p) => p.id));
    const personIds = new Set(buildPeople().map((p) => p.id));
    const partIds = new Set(buildParts().map((p) => p.id));
    for (const c of concerts) for (const id of c.data.programOrder) expect(pieceIds).toContain(id);
    const chairs = buildChairs();
    for (const ch of chairs) {
      expect(chairSchema.safeParse(ch.data).success, ch.id).toBe(true);
      if (ch.data.personId) expect(personIds).toContain(ch.data.personId);
    }
    const chairIds = new Set(chairs.map((c) => c.id));
    const assignments = buildAssignments();
    expect(assignments.length).toBeGreaterThan(100);
    for (const a of assignments) {
      expect(assignmentSchema.safeParse(a.data).success, a.id).toBe(true);
      expect(chairIds).toContain(a.data.chairId);
      expect(partIds).toContain(a.data.partId);
      expect(partIds).toContain(a.data.partId);
    }
    expect(new Set(assignments.map((a) => a.id)).size).toBe(assignments.length);
    // Spring concert leaves the inactive player's chair empty.
    expect(chairs.filter((c) => !c.data.personId)).toHaveLength(1);
  });

  it('has events that parse and refer to the concerts', () => {
    const events = buildEvents();
    expect(events.length).toBeGreaterThanOrEqual(8);
    const concertIds = new Set(buildConcerts().map((c) => c.id));
    for (const e of events) {
      expect(eventSchema.safeParse(e.data).success, e.id).toBe(true);
      if (e.data.concertId) expect(concertIds).toContain(e.data.concertId);
    }
  });
});
