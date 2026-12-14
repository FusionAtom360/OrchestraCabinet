import { sectionsOf, sortChairs, type ChairRow } from './seating';

export interface HiringSection {
  section: string;
  /** Chairs in this section with nobody seated, in chair order. */
  chairs: ChairRow[];
  open: number;
  /** All chairs in the section, seated or not. */
  size: number;
}

export interface HiringNeeds {
  total: number;
  /** Only sections with at least one open chair, in orchestra order. */
  sections: HiringSection[];
}

/** Hiring needs: the chairs of one concert with no person assigned, by section. */
export function hiringNeeds(chairs: readonly ChairRow[]): HiringNeeds {
  const sorted = sortChairs(chairs);
  const sections = sectionsOf(sorted).flatMap((section) => {
    const inSection = sorted.filter((c) => c.section === section);
    const empty = inSection.filter((c) => !c.personId);
    return empty.length === 0
      ? []
      : [{ section, chairs: empty, open: empty.length, size: inSection.length }];
  });
  return { total: sections.reduce((n, s) => n + s.open, 0), sections };
}
