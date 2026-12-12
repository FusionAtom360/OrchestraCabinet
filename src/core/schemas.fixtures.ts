// Valid sample records for schema tests. Dates are plain Date values: src/data converts
// Firestore Timestamps to Date at the boundary, so src/core never imports Firebase.
const at = (iso: string) => new Date(iso);

export const validPerson = {
  firstName: 'Ada',
  lastName: 'Lovelace',
  displayName: 'Ada Lovelace',
  email: 'ada@example.edu',
  status: 'student',
  primaryInstrument: 'Horn',
  secondaryInstrument: 'Trumpet',
  professionalDesignation: '',
  active: true,
};

export const validPiece = {
  title: 'Symphony No. 5',
  composer: 'Ludwig van Beethoven',
  composerBirthYear: 1770,
  composerDeathYear: 1827,
  arranger: '',
  yearComposed: 1808,
  durationSeconds: 1980,
  instrumentation: '2222-2200-timp-str',
  availableParts: ['Horn 1', 'Horn 2'],
};

export const validPart = {
  name: 'Horn 2',
  number: 2,
  oneDriveLink: 'https://onedrive.example.com/s/abc123',
  pageCount: 12,
};

export const validConcert = {
  title: 'Fall Concert',
  semester: 'Fall 2026',
  startsAt: at('2026-12-05T04:00:00Z'),
  venue: 'Main Hall',
  rehearsalDates: [at('2026-11-20T03:00:00Z')],
  dressRehearsalDate: at('2026-12-03T03:00:00Z'),
  deadlines: [{ label: 'Parts out', date: at('2026-11-01T07:00:00Z') }],
  programOrder: ['piece-1', 'piece-2'],
  intermissionAfter: 1,
  programText: 'Welcome to the concert.',
};

export const validChair = {
  label: 'Horn 3',
  section: 'Horn',
  personId: 'person-1',
  standNumber: 2,
};

export const validAssignment = {
  concertId: 'concert-1',
  pieceId: 'piece-1',
  partId: 'part-1',
  chairId: 'chair-1',
  copies: 2,
};

export const validEvent = {
  type: 'rehearsal',
  date: at('2026-11-20T03:00:00Z'),
  concertId: 'concert-1',
  description: 'Full orchestra',
};

export const validSignupSheet = {
  title: 'Spring auditions',
  slots: [{ label: 'Mon 3:00', capacity: 1 }],
  fields: ['Name', 'Email', 'Instrument'],
  opensAt: at('2026-12-01T08:00:00Z'),
  closesAt: at('2026-12-10T08:00:00Z'),
  publicLink: 'spring-auditions',
};

export const validStagePlan = {
  concertId: 'concert-1',
  venue: 'Main Hall',
  positions: [{ label: 'Horn 3', chairId: 'chair-1', x: 4.5, y: 6 }],
};

export const validTemplate = {
  type: 'nameTag',
  name: 'Orchestra_Label',
  version: 1,
  fileHash: 'a'.repeat(64),
  fileSize: 8,
};

export const validUser = { email: 'kim@example.edu', role: 'admin' };

export const validHistory = {
  collection: 'people',
  recordId: 'person-1',
  editorEmail: 'kim@example.edu',
  at: at('2026-12-11T18:00:00Z'),
  previous: { displayName: 'Ada' },
  next: { displayName: 'Ada Lovelace' },
};
