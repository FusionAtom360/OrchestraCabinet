import { z } from 'zod';

// Record schemas for every collection in the spec's Core records table.
// Dates are JavaScript Dates here: src/data converts Firestore Timestamps at the boundary,
// so src/core never imports Firebase. Record ids live on the document, not in these schemas.

const text = z.string().trim().min(1);
const optionalText = z.string().trim().optional();
const id = z.string().min(1);
const year = z.number().int().min(0).max(3000);
const count = z.number().int().min(1);
// Part links are OneDrive share links; only https is accepted.
const httpsUrl = z.url({ protocol: /^https$/ });

export const PERSON_STATUSES = ['student', 'alumni', 'faculty', 'professional'] as const;
export const EVENT_TYPES = ['rehearsal', 'sectional', 'deadline', 'concert'] as const;
export const TEMPLATE_TYPES = ['nameTag', 'program'] as const;
export const USER_ROLES = ['admin', 'editor'] as const;

export const personSchema = z.object({
  firstName: text,
  lastName: text,
  displayName: text,
  email: z.email().optional(),
  status: z.enum(PERSON_STATUSES),
  primaryInstrument: text,
  secondaryInstrument: optionalText,
  professionalDesignation: optionalText,
  active: z.boolean(),
});

export const pieceSchema = z.object({
  title: text,
  composer: text,
  composerBirthYear: year.optional(),
  composerDeathYear: year.optional(),
  arranger: optionalText,
  yearComposed: year.optional(),
  durationSeconds: z.number().int().min(1).optional(),
  instrumentation: optionalText,
  availableParts: z.array(text).default([]),
});

// Stored at pieces/{id}/parts.
export const partSchema = z.object({
  name: text,
  number: count.optional(),
  oneDriveLink: httpsUrl.optional(),
  pageCount: count.optional(),
});

export const concertSchema = z.object({
  title: text,
  semester: text,
  startsAt: z.date(),
  venue: text,
  rehearsalDates: z.array(z.date()).default([]),
  dressRehearsalDate: z.date().optional(),
  deadlines: z.array(z.object({ label: text, date: z.date() })).default([]),
  // Piece ids in concert order; intermissionAfter is how many pieces play before the break.
  programOrder: z.array(id).default([]),
  intermissionAfter: z.number().int().min(0).nullable().optional(),
  programText: optionalText,
});

// Stored at concerts/{id}/chairs. A chair holds a label, a section, an optional person
// and a stand number; the part it plays can change from piece to piece.
export const chairSchema = z.object({
  label: text,
  section: text,
  personId: id.optional(),
  standNumber: count.optional(),
});

// Stored at concerts/{id}/assignments: the part a chair plays in a piece.
export const assignmentSchema = z.object({
  concertId: id,
  pieceId: id,
  partId: id,
  chairId: id,
  copies: count,
});

export const eventSchema = z.object({
  type: z.enum(EVENT_TYPES),
  date: z.date(),
  concertId: id.optional(),
  description: optionalText,
});

export const signupSheetSchema = z
  .object({
    title: text,
    slots: z.array(z.object({ label: text, capacity: count })),
    fields: z.array(text),
    opensAt: z.date(),
    closesAt: z.date(),
    publicLink: optionalText,
  })
  .refine((sheet) => sheet.closesAt > sheet.opensAt, {
    path: ['closesAt'],
    message: 'Must be after the open date',
  });

export const stagePlanSchema = z.object({
  concertId: id,
  venue: text,
  positions: z.array(
    z.object({ label: text, chairId: id.optional(), x: z.number(), y: z.number() }),
  ),
});

// A template is either a stored file (base64, under 1 MB) or a layout definition.
export const templateSchema = z
  .object({
    type: z.enum(TEMPLATE_TYPES),
    name: text,
    version: count,
    fileBase64: z.string().min(1).optional(),
    layout: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((t) => t.fileBase64 !== undefined || t.layout !== undefined, {
    path: ['fileBase64'],
    message: 'Provide a file or a layout',
  });

// Stored at users/{email}.
export const userSchema = z.object({
  email: z.email(),
  role: z.enum(USER_ROLES),
});

// One entry per write to a source-of-truth record. previous is null for a create,
// next is null for a delete.
const recordSnapshot = z.record(z.string(), z.unknown()).nullable();
export const historySchema = z.object({
  collection: text,
  recordId: id,
  editorEmail: text,
  at: z.date(),
  previous: recordSnapshot,
  next: recordSnapshot,
});

export type PersonStatus = (typeof PERSON_STATUSES)[number];
export type EventType = (typeof EVENT_TYPES)[number];
export type UserRole = (typeof USER_ROLES)[number];
export type Person = z.infer<typeof personSchema>;
export type Piece = z.infer<typeof pieceSchema>;
export type Part = z.infer<typeof partSchema>;
export type Concert = z.infer<typeof concertSchema>;
export type Chair = z.infer<typeof chairSchema>;
export type Assignment = z.infer<typeof assignmentSchema>;
export type CalendarEvent = z.infer<typeof eventSchema>;
export type SignupSheet = z.infer<typeof signupSheetSchema>;
export type StagePlan = z.infer<typeof stagePlanSchema>;
export type Template = z.infer<typeof templateSchema>;
export type AppUser = z.infer<typeof userSchema>;
export type HistoryEntry = z.infer<typeof historySchema>;
