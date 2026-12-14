// Valid records for tests that need a write the shape rules (T-155) will admit, so a denial
// in those tests is caused by what the test is about and not by a malformed record.
import * as v from '../../src/core/schemas.fixtures';

type Rec = Record<string, unknown>;

export const person = (over: Rec = {}): Rec => ({ ...v.validPerson, ...over });

// A layout-only template needs no file document.
const layoutTemplate = { type: 'program', name: 'Program', version: 1, layout: { columns: 2 } };

/** One valid record for each source-of-truth collection path. */
export function validFor(collection: string): Rec {
  if (collection === 'people') return person();
  if (collection === 'pieces') return { ...v.validPiece };
  if (/^pieces\/[^/]+\/parts$/.test(collection)) return { ...v.validPart };
  if (collection === 'concerts') return { ...v.validConcert };
  if (/^concerts\/[^/]+\/chairs$/.test(collection)) return { ...v.validChair };
  if (/^concerts\/[^/]+\/assignments$/.test(collection)) return { ...v.validAssignment };
  if (collection === 'events') return { ...v.validEvent };
  if (collection === 'signupSheets') return { ...v.validSignupSheet };
  if (collection === 'stagePlans') return { ...v.validStagePlan };
  if (collection === 'templates') return { ...layoutTemplate };
  if (collection === 'settings') return { links: [] };
  throw new Error(`No valid record for ${collection}`);
}
